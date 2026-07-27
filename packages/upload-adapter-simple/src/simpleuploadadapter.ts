// SPDX-License-Identifier: MIT

import {
	normalizeImageSource,
	type ImageUploadAdapter,
	type ImageUploadContext,
	type ImageUploadResult,
} from '@editor-clone/image';
import {
	type NormalizedSimpleUploadAdapterConfig,
	type SimpleUploadHeaderValue,
} from './simpleuploadadapterconfig.js';

export type SimpleUploadUrls = Readonly<Record<string, string> & { default: string }>;

export interface SimpleUploadResult extends ImageUploadResult {
	readonly urls: SimpleUploadUrls;
}

/** Sends an image File as multipart/form-data and resolves it from a JSON URL response. */
export class SimpleImageUploadAdapter implements ImageUploadAdapter {
	private _xhr: XMLHttpRequest | null = null;

	constructor(
		private readonly _context: ImageUploadContext,
		private readonly _config: NormalizedSimpleUploadAdapterConfig,
	) {}

	async upload(): Promise<SimpleUploadResult> {
		const { file, signal } = this._context;
		assertAllowedImage(file, this._config);
		const uploadUrl = this._config.uploadUrl;
		if (!uploadUrl) throw new Error('SimpleUploadAdapter requires simpleUploadAdapter.uploadUrl');
		if (signal.aborted) throw new Error('Simple upload aborted');
		this._context.update({ loaded: 0, total: file.size, percent: 0 });
		const response = await this._sendMultipart(file, signal, uploadUrl);
		if (signal.aborted) throw new Error('Simple upload aborted');
		const urls = normalizeSimpleUploadResponse(response);
		this._context.update({ loaded: file.size, total: file.size, percent: 100 });
		return { src: urls.default, urls };
	}

	abort(): void {
		this._xhr?.abort();
	}

	private async _sendMultipart(file: File, signal: AbortSignal, uploadUrl: string): Promise<unknown> {
		const headers = await resolveUploadHeaders(this._config.headers);
		if (signal.aborted) throw new Error('Simple upload aborted');

		return new Promise((resolve, reject) => {
			const xhr = new XMLHttpRequest();
			this._xhr = xhr;
			let settled = false;

			const finish = (callback: () => void): void => {
				if (settled) return;
				settled = true;
				signal.removeEventListener('abort', onAbort);
				this._xhr = null;
				callback();
			};
			const onAbort = (): void => {
				try {
					xhr.abort();
				} catch {
					// Some DOM implementations throw if aborting an already-finished request.
				}
				finish(() => reject(new Error('Simple upload aborted')));
			};

			xhr.addEventListener('load', () => {
				if (xhr.status < 200 || xhr.status >= 300) {
					finish(() => reject(new Error(`Simple upload failed with HTTP ${xhr.status}`)));
					return;
				}
				finish(() => resolve(parseJsonResponse(xhr)));
			});
			xhr.addEventListener('error', () => finish(() => reject(new Error('Simple upload failed'))));
			xhr.addEventListener('abort', () => finish(() => reject(new Error('Simple upload aborted'))));
			xhr.upload.addEventListener('progress', event => {
				const total = event.lengthComputable && event.total > 0 ? event.total : file.size;
				this._context.update({ loaded: event.loaded, total });
			});
			signal.addEventListener('abort', onAbort, { once: true });

			xhr.open('POST', uploadUrl, true);
			xhr.withCredentials = this._config.withCredentials;
			xhr.responseType = 'text';
			for (const [header, value] of Object.entries(headers)) xhr.setRequestHeader(header, value);

			if (signal.aborted) {
				onAbort();
				return;
			}
			xhr.send(createFormData(file, this._config));
		});
	}
}

async function resolveUploadHeaders(
	headers: Readonly<Record<string, SimpleUploadHeaderValue>>,
): Promise<Record<string, string>> {
	const out: Record<string, string> = {};
	for (const [header, value] of Object.entries(headers)) {
		const resolved = typeof value === 'function' ? await value() : value;
		if (resolved === undefined || resolved === null) continue;
		out[header] = String(resolved);
	}
	return out;
}

export function assertAllowedImage(file: File, config: NormalizedSimpleUploadAdapterConfig): void {
	if (!file.type.startsWith('image/')) throw new Error('Simple upload adapter accepts image files only');
	const type = file.type.toLowerCase();
	if (!config.allowedMimeTypes.includes(type)) throw new Error(`Unsupported image type: ${file.type}`);
	if (file.size > config.maxBytes) {
		throw new Error(`Image is too large for simple upload (${file.size} bytes > ${config.maxBytes} bytes)`);
	}
}

export function normalizeSimpleUploadResponse(raw: unknown): SimpleUploadUrls {
	if (!isPlainObject(raw)) throw new Error('Simple upload response must be a JSON object');
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(raw)) {
		const safeUrl = normalizeImageSource(value);
		if (safeUrl) out[key] = safeUrl;
	}
	if (!out.default && out.url) out.default = out.url;
	if (!out.default && out.location) out.default = out.location;
	if (!out.default) throw new Error('Simple upload response must include a safe default URL');
	return out as SimpleUploadUrls;
}

function createFormData(file: File, config: NormalizedSimpleUploadAdapterConfig): FormData {
	const form = new FormData();
	form.append(config.fieldName, file, file.name);
	for (const [key, value] of Object.entries(config.extraFormData)) {
		if (value instanceof Blob) form.append(key, value);
		else form.append(key, value);
	}
	return form;
}

function parseJsonResponse(xhr: XMLHttpRequest): unknown {
	const body = xhr.responseText || String(xhr.response ?? '');
	try {
		return JSON.parse(body);
	} catch {
		throw new Error('Simple upload response must be valid JSON');
	}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}
