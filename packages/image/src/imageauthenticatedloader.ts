// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { view } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';

export type ImageLoadHeaders =
	| HeadersInit
	| ((url: string, editor: Editor) => HeadersInit | null | undefined | Promise<HeadersInit | null | undefined>);

export interface ImageLoadConfig {
	/** Prefix used to resolve relative image sources for editing previews. */
	readonly urlPrefix?: string;
	/** Optional final URL transformer. */
	readonly transformUrl?: (url: string, editor: Editor) => string | Promise<string>;
	/** Headers sent by the authenticated preview request. */
	readonly headers?: ImageLoadHeaders | null;
	readonly credentials?: RequestCredentials;
	readonly mode?: RequestMode;
	readonly referrerPolicy?: ReferrerPolicy;
	readonly cache?: RequestCache;
	readonly retry?: boolean | ImageLoadRetryConfig;
	/** Migration alias for integrations that prefer a flat retry count. */
	readonly retryAttempts?: number;
	readonly retryDelayMs?: number;
}

export interface ImageLoadRetryConfig {
	/** Number of retries after the initial request. Defaults to 2, capped at 10. */
	readonly attempts?: number;
	readonly baseDelayMs?: number;
	readonly maxDelayMs?: number;
	readonly backoffFactor?: number;
	readonly retryOnStatuses?: ReadonlyArray<number>;
	readonly retryNetworkErrors?: boolean;
	readonly respectRetryAfter?: boolean;
}

interface NormalizedImageLoadRetryConfig {
	readonly attempts: number;
	readonly baseDelayMs: number;
	readonly maxDelayMs: number;
	readonly backoffFactor: number;
	readonly retryOnStatuses: ReadonlySet<number>;
	readonly retryNetworkErrors: boolean;
	readonly respectRetryAfter: boolean;
}

interface LoadedPreview {
	readonly source: string;
	readonly controller: AbortController;
	objectUrl: string | null;
}

const ORIGINAL_SOURCE_ATTRIBUTE = 'data-editor-clone-authenticated-source';
const LOAD_STATE_ATTRIBUTE = 'data-editor-clone-authenticated-load';
const DEFAULT_RETRY_STATUSES = [408, 425, 429, 500, 502, 503, 504] as const;

class ImageLoadHttpError extends Error {
	readonly status: number;
	readonly retryAfter: string | null;

	constructor(response: Response) {
		super(`Image preview request failed with ${response.status}`);
		this.status = response.status;
		this.retryAfter = response.headers.get('retry-after');
	}
}

class ImageLoadContentTypeError extends Error {}

/**
 * Loads editing-only image previews through fetch so integrations can attach
 * authentication headers. Model/data sources remain unchanged.
 */
export default class ImageAuthenticatedLoader {
	private readonly _editor: Editor;
	private readonly _previews = new Map<HTMLImageElement, LoadedPreview>();
	private _scheduled = false;
	private _destroyed = false;

	private readonly _scheduleHandler = (): void => this.schedule();

	constructor(editor: Editor) {
		this._editor = editor;
	}

	init(): void {
		this._editor.editing.view.on('before:forceRender', this._scheduleHandler);
		this._editor.model.on('change:data', this._scheduleHandler);
		this.schedule();
	}

	schedule(): void {
		if (this._destroyed || this._scheduled) return;
		this._scheduled = true;
		queueMicrotask(() => {
			this._scheduled = false;
			if (!this._destroyed) this._scan();
		});
	}

	destroy(): void {
		if (this._destroyed) return;
		this._destroyed = true;
		this._editor.editing.view.off('before:forceRender', this._scheduleHandler);
		this._editor.model.off('change:data', this._scheduleHandler);
		for (const preview of this._previews.values()) {
			preview.controller.abort();
			if (preview.objectUrl) URL.revokeObjectURL(preview.objectUrl);
		}
		this._previews.clear();
	}

	private _scan(): void {
		const root = readEditableElement(this._editor);
		if (!root) return;
		const images = new Set(root.querySelectorAll<HTMLImageElement>('img[src], img[data-editor-clone-authenticated-source]'));

		for (const [image, preview] of this._previews) {
			if (images.has(image) && image.isConnected) continue;
			preview.controller.abort();
			if (preview.objectUrl) URL.revokeObjectURL(preview.objectUrl);
			this._previews.delete(image);
		}

		for (const image of images) {
			const source = readOriginalSource(image, this._previews.get(image));
			if (!source || /^(?:data|blob):/i.test(source)) continue;
			const current = this._previews.get(image);
			if (current?.source === source) {
				if (current.objectUrl && image.getAttribute('src') !== current.objectUrl) {
					this._setViewSource(image, current.objectUrl, 'loaded');
				}
				continue;
			}
			if (current) {
				current.controller.abort();
				if (current.objectUrl) URL.revokeObjectURL(current.objectUrl);
			}
			const preview: LoadedPreview = {
				source,
				controller: new AbortController(),
				objectUrl: null,
			};
			this._previews.set(image, preview);
			this._setViewSourceMetadata(image, source, 'loading');
			void this._load(image, preview);
		}
	}

	private async _load(image: HTMLImageElement, preview: LoadedPreview): Promise<void> {
		try {
			const config = readImageLoadConfig(this._editor);
			const retry = normalizeRetryConfig(config);
			const url = await resolveLoadUrl(preview.source, config, this._editor);
			const headers = await resolveHeaders(config.headers, url, this._editor);
			let blob: Blob | null = null;

			for (let attempt = 0; attempt <= retry.attempts; attempt++) {
				this._setViewAttempt(image, attempt + 1, attempt === 0 ? 'loading' : 'retrying');
				try {
					const response = await fetch(url, {
						headers: headers ?? undefined,
						credentials: normalizeCredentials(config.credentials),
						mode: normalizeMode(config.mode),
						referrerPolicy: normalizeReferrerPolicy(config.referrerPolicy),
						cache: normalizeCache(config.cache),
						signal: preview.controller.signal,
					});
					if (!response.ok) throw new ImageLoadHttpError(response);
					blob = await response.blob();
					if (blob.type && !blob.type.toLowerCase().startsWith('image/')) {
						throw new ImageLoadContentTypeError(
							`Image preview response has non-image content type: ${blob.type}`,
						);
					}
					break;
				} catch (error) {
					if (preview.controller.signal.aborted) return;
					if (attempt >= retry.attempts || !shouldRetryImageLoad(error, retry)) throw error;
					const delay = retryDelayForAttempt(error, attempt, retry);
					this._setViewRetry(image, attempt + 2, delay, normalizeErrorMessage(error));
					if (!(await waitForRetry(delay, preview.controller.signal))) return;
				}
			}
			if (!blob) return;
			if (this._destroyed || preview.controller.signal.aborted || this._previews.get(image) !== preview) return;
			const objectUrl = URL.createObjectURL(blob);
			preview.objectUrl = objectUrl;
			this._setViewSource(image, objectUrl, 'loaded');
		} catch (error) {
			if (preview.controller.signal.aborted || this._previews.get(image) !== preview) return;
			this._setViewError(image, normalizeErrorMessage(error));
		}
	}

	private _setViewSource(image: HTMLImageElement, source: string, state: string): void {
		const viewImage = this._findViewImage(image);
		if (!viewImage) return;
		this._editor.editing.view.change(writer => {
			writer.setAttribute(viewImage, 'src', source);
			writer.removeAttribute(viewImage, 'srcset');
			writer.setAttribute(viewImage, LOAD_STATE_ATTRIBUTE, state);
			writer.removeAttribute(viewImage, 'data-editor-clone-authenticated-load-error');
		});
	}

	private _setViewSourceMetadata(image: HTMLImageElement, source: string, state: string): void {
		const viewImage = this._findViewImage(image);
		if (!viewImage) return;
		this._editor.editing.view.change(writer => {
			writer.setAttribute(viewImage, ORIGINAL_SOURCE_ATTRIBUTE, source);
			writer.setAttribute(viewImage, LOAD_STATE_ATTRIBUTE, state);
		});
	}

	private _setViewError(image: HTMLImageElement, message: string): void {
		const viewImage = this._findViewImage(image);
		if (!viewImage) return;
		this._editor.editing.view.change(writer => {
			writer.setAttribute(viewImage, LOAD_STATE_ATTRIBUTE, 'error');
			writer.setAttribute(viewImage, 'data-editor-clone-authenticated-load-error', message);
		});
	}

	private _setViewAttempt(image: HTMLImageElement, attempt: number, state: string): void {
		const viewImage = this._findViewImage(image);
		if (!viewImage) return;
		this._editor.editing.view.change(writer => {
			writer.setAttribute(viewImage, LOAD_STATE_ATTRIBUTE, state);
			writer.setAttribute(viewImage, 'data-editor-clone-authenticated-load-attempt', String(attempt));
		});
	}

	private _setViewRetry(
		image: HTMLImageElement,
		nextAttempt: number,
		delay: number,
		message: string,
	): void {
		const viewImage = this._findViewImage(image);
		if (!viewImage) return;
		this._editor.editing.view.change(writer => {
			writer.setAttribute(viewImage, LOAD_STATE_ATTRIBUTE, 'retrying');
			writer.setAttribute(viewImage, 'data-editor-clone-authenticated-load-attempt', String(nextAttempt));
			writer.setAttribute(viewImage, 'data-editor-clone-authenticated-retry-delay', String(delay));
			writer.setAttribute(viewImage, 'data-editor-clone-authenticated-load-error', message);
		});
	}

	private _findViewImage(image: HTMLImageElement): view.ViewElement | null {
		const renderer = (
			this._editor.editing.view as unknown as {
				_getRenderer?: () => { readonly domConverter: view.DomConverter } | null;
			}
		)._getRenderer?.();
		const node = renderer?.domConverter.findCorrespondingViewNode(image);
		return node instanceof view.ViewElement && node.name === 'img' ? node : null;
	}
}

export function isAuthenticatedImageLoadingConfigured(editor: Editor): boolean {
	const config = readImageLoadConfig(editor);
	return Boolean(
		config.headers ||
			config.urlPrefix ||
			config.transformUrl ||
			normalizeRetryConfig(config).attempts > 0,
	);
}

function readEditableElement(editor: Editor): HTMLElement | null {
	const ui = getEditorUI(editor) as {
		readonly view?: { readonly editableView?: { readonly element?: HTMLElement | null } };
	} | null;
	return ui?.view?.editableView?.element ?? null;
}

function readImageLoadConfig(editor: Editor): ImageLoadConfig {
	const value = editor.config.get('image.load');
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as ImageLoadConfig)
		: {};
}

function normalizeRetryConfig(config: ImageLoadConfig): NormalizedImageLoadRetryConfig {
	const flatAttempts = normalizeInteger(config.retryAttempts, 0, 0, 10);
	const retry = config.retry;
	const enabled = retry === true || (typeof retry === 'object' && retry !== null) || flatAttempts > 0;
	const options = typeof retry === 'object' && retry !== null ? retry : {};
	const attempts = enabled ? normalizeInteger(options.attempts, flatAttempts || 2, 0, 10) : 0;
	const baseDelayMs = normalizeInteger(
		options.baseDelayMs,
		normalizeInteger(config.retryDelayMs, 250, 0, 60_000),
		0,
		60_000,
	);
	const maxDelayMs = normalizeInteger(options.maxDelayMs, 5_000, baseDelayMs, 60_000);
	const backoffFactor =
		typeof options.backoffFactor === 'number' &&
		Number.isFinite(options.backoffFactor) &&
		options.backoffFactor >= 1 &&
		options.backoffFactor <= 10
			? options.backoffFactor
			: 2;
	const statuses =
		options.retryOnStatuses?.filter(
			status => Number.isSafeInteger(status) && status >= 100 && status <= 599,
		) ?? DEFAULT_RETRY_STATUSES;
	return {
		attempts,
		baseDelayMs,
		maxDelayMs,
		backoffFactor,
		retryOnStatuses: new Set(statuses),
		retryNetworkErrors: options.retryNetworkErrors !== false,
		respectRetryAfter: options.respectRetryAfter !== false,
	};
}

function normalizeInteger(
	value: unknown,
	fallback: number,
	minimum: number,
	maximum: number,
): number {
	return typeof value === 'number' && Number.isSafeInteger(value)
		? Math.max(minimum, Math.min(maximum, value))
		: fallback;
}

function shouldRetryImageLoad(
	error: unknown,
	config: NormalizedImageLoadRetryConfig,
): boolean {
	if (error instanceof ImageLoadContentTypeError) return false;
	if (error instanceof ImageLoadHttpError) return config.retryOnStatuses.has(error.status);
	return config.retryNetworkErrors;
}

function retryDelayForAttempt(
	error: unknown,
	attempt: number,
	config: NormalizedImageLoadRetryConfig,
): number {
	const retryAfter =
		config.respectRetryAfter && error instanceof ImageLoadHttpError
			? parseRetryAfter(error.retryAfter)
			: null;
	if (retryAfter !== null) return Math.min(config.maxDelayMs, retryAfter);
	return Math.min(
		config.maxDelayMs,
		Math.round(config.baseDelayMs * config.backoffFactor ** attempt),
	);
}

function parseRetryAfter(value: string | null): number | null {
	if (!value) return null;
	const seconds = Number(value);
	if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1_000);
	const date = Date.parse(value);
	if (!Number.isFinite(date)) return null;
	return Math.max(0, date - Date.now());
}

function waitForRetry(delay: number, signal: AbortSignal): Promise<boolean> {
	if (signal.aborted) return Promise.resolve(false);
	if (delay <= 0) return Promise.resolve(true);
	return new Promise(resolve => {
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolve(true);
		}, delay);
		const onAbort = (): void => {
			clearTimeout(timer);
			resolve(false);
		};
		signal.addEventListener('abort', onAbort, { once: true });
	});
}

function readOriginalSource(image: HTMLImageElement, preview: LoadedPreview | undefined): string {
	const current = image.getAttribute('src')?.trim() ?? '';
	if (current && !current.startsWith('blob:')) return current;
	return image.getAttribute(ORIGINAL_SOURCE_ATTRIBUTE)?.trim() || preview?.source || '';
}

async function resolveLoadUrl(source: string, config: ImageLoadConfig, editor: Editor): Promise<string> {
	let resolved = source;
	const prefix = typeof config.urlPrefix === 'string' ? config.urlPrefix.trim() : '';
	if (prefix && !/^[A-Za-z][A-Za-z0-9+.-]*:/u.test(source)) {
		resolved = new URL(source, prefix.endsWith('/') ? prefix : `${prefix}/`).toString();
	}
	if (typeof config.transformUrl === 'function') {
		const transformed = await config.transformUrl(resolved, editor);
		if (typeof transformed === 'string' && transformed.trim()) resolved = transformed.trim();
	}
	return resolved;
}

async function resolveHeaders(
	headers: ImageLoadHeaders | null | undefined,
	url: string,
	editor: Editor,
): Promise<HeadersInit | null> {
	if (typeof headers === 'function') return (await headers(url, editor)) ?? null;
	return headers ?? null;
}

function normalizeCredentials(value: unknown): RequestCredentials {
	return value === 'omit' || value === 'include' || value === 'same-origin' ? value : 'same-origin';
}

function normalizeMode(value: unknown): RequestMode {
	return value === 'cors' || value === 'no-cors' || value === 'same-origin' ? value : 'cors';
}

function normalizeReferrerPolicy(value: unknown): ReferrerPolicy | undefined {
	const allowed: readonly ReferrerPolicy[] = [
		'',
		'no-referrer',
		'no-referrer-when-downgrade',
		'origin',
		'origin-when-cross-origin',
		'same-origin',
		'strict-origin',
		'strict-origin-when-cross-origin',
		'unsafe-url',
	];
	return typeof value === 'string' && allowed.includes(value as ReferrerPolicy)
		? (value as ReferrerPolicy)
		: undefined;
}

function normalizeCache(value: unknown): RequestCache {
	const allowed: readonly RequestCache[] = [
		'default',
		'force-cache',
		'no-cache',
		'no-store',
		'only-if-cached',
		'reload',
	];
	return typeof value === 'string' && allowed.includes(value as RequestCache)
		? (value as RequestCache)
		: 'no-cache';
}

function normalizeErrorMessage(error: unknown): string {
	return (error instanceof Error ? error.message : String(error || 'Image preview request failed')).slice(0, 500);
}
