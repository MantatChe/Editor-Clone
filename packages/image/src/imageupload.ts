// SPDX-License-Identifier: MIT

import { Command, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	IMAGE_ALT,
	IMAGE_BLOCK,
	IMAGE_INLINE,
	IMAGE_HEIGHT_ATTRIBUTE,
	IMAGE_LONGDESC,
	IMAGE_SIZES,
	IMAGE_SRC,
	IMAGE_SRCSET,
	IMAGE_UPLOAD_ERROR,
	IMAGE_UPLOAD_ID,
	IMAGE_UPLOAD_PROGRESS,
	IMAGE_UPLOAD_STATUS,
	IMAGE_WIDTH_ATTRIBUTE,
	type ImageUploadStatus,
} from './constants.js';
import {
	normalizeAltText,
	normalizeImageDimensionAttribute,
	normalizeImageLongdesc,
	normalizeImageSizes,
	normalizeImageSource,
	normalizeImageSourceWithPolicy,
	normalizeImageSrcset,
} from './imageutils.js';
import { readImageSourcePolicy } from './imagesourcepolicy.js';

export interface ImageUploadProgress {
	readonly loaded?: number;
	readonly total?: number;
	readonly percent?: number;
}

export interface ImageUploadResult {
	readonly src: string;
	readonly alt?: string;
	readonly srcset?: string | Record<string, string>;
	readonly sizes?: string;
	readonly longdesc?: string;
	readonly width?: string | number;
	readonly height?: string | number;
	readonly [key: string]: unknown;
}

export interface ImageUploadContext {
	readonly file: File;
	readonly uploadId: string;
	readonly signal: AbortSignal;
	update(progress: ImageUploadProgress): void;
}

export interface ImageUploadConfirmationContext {
	readonly file: File;
	readonly uploadId: string;
	readonly previewSrc: string;
	readonly signal: AbortSignal;
	readonly inline?: boolean;
	readonly alt?: string;
}

export interface ImageUploadConfirmationDecision {
	readonly accepted: boolean;
	readonly inline?: boolean;
	readonly alt?: string;
}

export type ImageUploadConfirmationProvider = (
	context: ImageUploadConfirmationContext,
) =>
	| boolean
	| ImageUploadConfirmationDecision
	| Promise<boolean | ImageUploadConfirmationDecision>;

export interface ImageUploadConfirmationEvent {
	readonly file: File;
	readonly uploadId: string;
	readonly reason: 'confirmation-declined' | 'confirmation-error' | 'aborted';
	readonly message?: string;
}

export interface ImageUploadUnsupportedFileEvent {
	readonly file: File;
	readonly reason: 'invalid-type' | 'unsupported-type';
	readonly message: string;
}

export interface ImageUploadAdapter {
	upload(): Promise<ImageUploadResult>;
	abort?(): void;
}

export type ImageUploadAdapterFactory = (
	context: ImageUploadContext,
) => ImageUploadAdapter | Promise<ImageUploadAdapter>;

export interface UploadImageOptions {
	readonly file?: File;
	readonly inline?: boolean;
	readonly alt?: string;
	readonly previewSrc?: string;
}

interface UploadRecord {
	readonly uploadId: string;
	readonly controller: AbortController;
	readonly file: File;
	phase: 'confirmation' | 'uploading';
	adapter?: ImageUploadAdapter;
}

const FALLBACK_UPLOAD_PREVIEW_SRC =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';
const KNOWN_IMAGE_UPLOAD_EXTENSIONS = new Set([
	'apng',
	'avif',
	'bmp',
	'gif',
	'jfi',
	'jfif',
	'jif',
	'jpeg',
	'jpg',
	'png',
	'svg',
	'webp',
]);
const RESERVED_IMAGE_UPLOAD_RESULT_KEYS = new Set([
	'src',
	'url',
	'alt',
	'srcset',
	'sizes',
	'longdesc',
	'width',
	'height',
]);
const IMAGE_UPLOAD_UNDO_GROUP_PREFIX = 'image-upload:';
const ABORTED_CONFIRMATION = Symbol('aborted-image-upload-confirmation');

/** Coordinates model placeholders with user-supplied image upload adapters. */
export class ImageUploadManager {
	private readonly _records = new Map<string, UploadRecord>();
	private _nextId = 1;

	constructor(private readonly _editor: Editor) {}

	hasAdapter(): boolean {
		return typeof this._getAdapterFactory() === 'function';
	}

	hasActiveUpload(): boolean {
		return this._records.size > 0;
	}

	async upload(options: UploadImageOptions): Promise<ImageUploadResult | null> {
		const file = options.file;
		if (!(file instanceof File)) return null;
		if (!isSupportedImageUploadFile(file)) {
			this._unsupportedFile(file, 'invalid-type', `Unsupported image upload file type: ${file.type || 'unknown'}`);
			return null;
		}

		const factory = this._getAdapterFactory();
		const decodedPreviewSrc = options.previewSrc
			? normalizeImageSource(options.previewSrc)
			: await readFileAsDataUrl(file);
		const previewSrc = decodedPreviewSrc ?? FALLBACK_UPLOAD_PREVIEW_SRC;
		if (!previewSrc) return null;

		const uploadId = this._createUploadId();
		const controller = new AbortController();
		const record: UploadRecord = { uploadId, controller, file, phase: 'confirmation' };
		const confirmationProvider = this._getConfirmationProvider();
		let inline = options.inline;
		let alt = options.alt;

		if (confirmationProvider) {
			this._records.set(uploadId, record);
			const confirmation = await this._requestConfirmation(confirmationProvider, {
				file,
				uploadId,
				previewSrc,
				signal: controller.signal,
				inline,
				alt,
			});
			if (confirmation === null) {
				this._records.delete(uploadId);
				return null;
			}
			if (!confirmation.accepted) {
				this._confirmationEvent('imageUpload:cancelled', {
					file,
					uploadId,
					reason: 'confirmation-declined',
				});
				this._records.delete(uploadId);
				return null;
			}
			inline = confirmation.inline ?? inline;
			alt = confirmation.alt ?? alt;
		}

		if (!factory) {
			this._records.delete(uploadId);
			this._editor.execute('insertImage', { src: previewSrc, alt, inline });
			return { src: previewSrc, alt };
		}

		record.phase = 'uploading';
		this._records.set(uploadId, record);
		const undoGroup = uploadUndoGroup(uploadId);

		this._editor.execute('insertImage', {
			src: previewSrc,
			alt,
			inline,
			uploadId,
			uploadStatus: 'uploading',
			uploadProgress: 0,
			undoGroup,
		});

		const context: ImageUploadContext = {
			file,
			uploadId,
			signal: controller.signal,
			update: progress => this._updateProgress(uploadId, progress),
		};

		try {
			record.adapter = await factory(context);
			if (!record.adapter || typeof record.adapter.upload !== 'function') {
				throw new Error('Image upload adapter must expose upload()');
			}
			const result = await record.adapter.upload();
			if (controller.signal.aborted) throw new Error('Upload aborted');
			const sourcePolicy = readImageSourcePolicy(this._editor);
			const src = normalizeImageSourceWithPolicy(resolveUploadResultSource(result), sourcePolicy);
			if (!src) throw new Error('Image upload adapter returned an unsafe or blocked src');
			const completedResult = { ...result, src, alt: result.alt ?? alt };
			this._complete(uploadId, completedResult);
			return completedResult;
		} catch (error) {
			const aborted = controller.signal.aborted;
			if (!aborted && isUnsupportedFileError(error)) {
				this._unsupportedFile(file, 'unsupported-type', errorMessage(error));
			}
			this._fail(uploadId, aborted ? 'aborted' : 'error', aborted ? 'Upload aborted' : errorMessage(error));
			return null;
		} finally {
			this._records.delete(uploadId);
		}
	}

	abort(uploadId: string): boolean {
		const record = this._records.get(uploadId);
		if (!record) return false;
		record.controller.abort();
		record.adapter?.abort?.();
		if (record.phase === 'confirmation') {
			this._confirmationEvent('imageUpload:cancelled', {
				file: record.file,
				uploadId,
				reason: 'aborted',
			});
		} else {
			this._fail(uploadId, 'aborted', 'Upload aborted');
		}
		this._records.delete(uploadId);
		return true;
	}

	abortAll(): void {
		for (const uploadId of [...this._records.keys()]) this.abort(uploadId);
	}

	private _createUploadId(): string {
		return `img-${Date.now().toString(36)}-${(this._nextId++).toString(36)}`;
	}

	private _getAdapterFactory(): ImageUploadAdapterFactory | null {
		const value = this._editor.config.get('image.upload.adapter');
		return typeof value === 'function' ? (value as ImageUploadAdapterFactory) : null;
	}

	private _getConfirmationProvider(): ImageUploadConfirmationProvider | null {
		const value = this._editor.config.get('image.upload.confirm');
		return typeof value === 'function' ? (value as ImageUploadConfirmationProvider) : null;
	}

	private async _requestConfirmation(
		provider: ImageUploadConfirmationProvider,
		context: ImageUploadConfirmationContext,
	): Promise<ImageUploadConfirmationDecision | null> {
		try {
			const result = await raceWithAbort(Promise.resolve(provider(context)), context.signal);
			if (result === ABORTED_CONFIRMATION) return null;
			return typeof result === 'boolean' ? { accepted: result } : result;
		} catch (error) {
			this._confirmationEvent('imageUpload:confirmationFailed', {
				file: context.file,
				uploadId: context.uploadId,
				reason: 'confirmation-error',
				message: errorMessage(error),
			});
			return null;
		}
	}

	private _confirmationEvent(
		name: 'imageUpload:cancelled' | 'imageUpload:confirmationFailed',
		event: ImageUploadConfirmationEvent,
	): void {
		this._editor.fire(name, {
			...event,
			message: event.message?.slice(0, 1000),
		});
	}

	private _updateProgress(uploadId: string, progress: ImageUploadProgress): void {
		const percent = normalizeProgress(progress);
		if (percent === null) return;
		this._changeImageByUploadId(uploadId, (writer, image) => {
			writer.setAttribute(IMAGE_UPLOAD_PROGRESS, percent, image);
		}, uploadUndoGroup(uploadId));
	}

	private _complete(uploadId: string, result: ImageUploadResult): void {
		this._changeImageByUploadId(uploadId, (writer, image) => {
			writer.setAttribute(IMAGE_SRC, result.src, image);
			const alt = normalizeAltText(result.alt);
			if (alt) writer.setAttribute(IMAGE_ALT, alt, image);
			const srcset = normalizeImageSrcset(result.srcset, readImageSourcePolicy(this._editor));
			if (srcset) writer.setAttribute(IMAGE_SRCSET, srcset, image);
			else writer.removeAttribute(IMAGE_SRCSET, image);
			const sizes = normalizeImageSizes(result.sizes);
			if (sizes) writer.setAttribute(IMAGE_SIZES, sizes, image);
			else writer.removeAttribute(IMAGE_SIZES, image);
			const longdesc = normalizeImageLongdesc(result.longdesc);
			if (longdesc) writer.setAttribute(IMAGE_LONGDESC, longdesc, image);
			else writer.removeAttribute(IMAGE_LONGDESC, image);
			const widthAttribute = normalizeImageDimensionAttribute(result.width);
			if (widthAttribute) writer.setAttribute(IMAGE_WIDTH_ATTRIBUTE, widthAttribute, image);
			else writer.removeAttribute(IMAGE_WIDTH_ATTRIBUTE, image);
			const heightAttribute = normalizeImageDimensionAttribute(result.height);
			if (heightAttribute) writer.setAttribute(IMAGE_HEIGHT_ATTRIBUTE, heightAttribute, image);
			else writer.removeAttribute(IMAGE_HEIGHT_ATTRIBUTE, image);
			for (const [key, value] of Object.entries(result)) {
				if (RESERVED_IMAGE_UPLOAD_RESULT_KEYS.has(key)) continue;
				if (!isSafeUploadResultAttributeValue(value)) continue;
				if (!this._editor.model.schema.checkAttribute(image, key)) continue;
				writer.setAttribute(key, value, image);
			}
			writer.removeAttribute(IMAGE_UPLOAD_ID, image);
			writer.removeAttribute(IMAGE_UPLOAD_STATUS, image);
			writer.removeAttribute(IMAGE_UPLOAD_PROGRESS, image);
			writer.removeAttribute(IMAGE_UPLOAD_ERROR, image);
		}, uploadUndoGroup(uploadId));
	}

	private _fail(uploadId: string, status: ImageUploadStatus, message: string): void {
		const errorMessage = message.slice(0, 1000);
		this._editor.fire('imageUpload:failed', { uploadId, status, message: errorMessage });
		this._changeImageByUploadId(uploadId, (writer, image) => {
			writer.remove(image);
		});
	}

	private _unsupportedFile(
		file: File,
		reason: ImageUploadUnsupportedFileEvent['reason'],
		message: string,
	): void {
		this._editor.fire('imageUpload:unsupportedFile', {
			file,
			reason,
			message: message.slice(0, 1000),
		} satisfies ImageUploadUnsupportedFileEvent);
	}

	private _changeImageByUploadId(
		uploadId: string,
		callback: (writer: model.Writer, image: model.Element) => void,
		undoGroup?: string | null,
	): void {
		this._editor.model.change(
			writer => {
				const image = findImageByUploadId(this._editor.model, uploadId);
				if (!image) return;
				callback(writer, image);
			},
			undoGroup ? { undoGroup } : undefined,
		);
	}
}

function uploadUndoGroup(uploadId: string): string {
	return `${IMAGE_UPLOAD_UNDO_GROUP_PREFIX}${uploadId}`;
}

function isSupportedImageUploadFile(file: File): boolean {
	if (file.type.startsWith('image/')) return true;
	if (file.type.trim()) return false;
	return KNOWN_IMAGE_UPLOAD_EXTENSIONS.has(fileExtension(file.name).toLowerCase());
}

function isSafeUploadResultAttributeValue(value: unknown): value is string | number | boolean {
	if (typeof value === 'string' || typeof value === 'boolean') return true;
	return typeof value === 'number' && Number.isFinite(value);
}

function fileExtension(fileName: string): string {
	const match = /\.([^.\\/]+)$/.exec(fileName.trim());
	return match?.[1] ?? '';
}

export class UploadImageCommand extends Command {
	constructor(private readonly _manager: ImageUploadManager) {
		super();
	}

	override execute(options: UploadImageOptions = {}): Promise<ImageUploadResult | null> {
		return this._manager.upload(options);
	}

	protected _checkEnabled(): boolean {
		return true;
	}
}

export class AbortImageUploadCommand extends Command {
	constructor(private readonly _manager: ImageUploadManager) {
		super();
	}

	override execute(options: { uploadId?: string } = {}): boolean {
		const uploadId =
			typeof options.uploadId === 'string' ? options.uploadId : findSelectedUploadId(this.editor?.model ?? null);
		return uploadId ? this._manager.abort(uploadId) : false;
	}

	protected _checkEnabled(): boolean {
		return this._manager.hasActiveUpload();
	}
}

function resolveUploadResultSource(result: ImageUploadResult & { readonly url?: unknown }): unknown {
	return typeof result.src === 'string' && result.src ? result.src : result.url;
}

export function findImageByUploadId(document: model.Document, uploadId: string): model.Element | null {
	const root = document.getRoot('main');
	return root ? findImageByUploadIdIn(root, uploadId) : null;
}

export function readFileAsDataUrl(file: File): Promise<string | null> {
	return new Promise(resolve => {
		const reader = new FileReader();
		reader.addEventListener('load', () => {
			const src = normalizeImageSource(String(reader.result ?? ''));
			resolve(src);
		});
		reader.addEventListener('error', () => resolve(null));
		reader.readAsDataURL(file);
	});
}

function findImageByUploadIdIn(parent: model.Element | model.DocumentFragment, uploadId: string): model.Element | null {
	for (const child of parent.getChildren()) {
		if (child instanceof model.Element) {
			if (
				(child.name === IMAGE_BLOCK || child.name === IMAGE_INLINE) &&
				child.getAttribute(IMAGE_UPLOAD_ID) === uploadId
			) {
				return child;
			}
			const nested = findImageByUploadIdIn(child, uploadId);
			if (nested) return nested;
		}
	}
	return null;
}

function findSelectedUploadId(document: model.Document | null): string | null {
	if (!document) return null;
	const position = document.selection.getFirstPosition();
	if (!position) return null;
	const parent = position.parent;
	if (parent instanceof model.Element) {
		const image = findNearestImage(parent, position.offset);
		const uploadId = image?.getAttribute(IMAGE_UPLOAD_ID);
		return typeof uploadId === 'string' ? uploadId : null;
	}
	return null;
}

function findNearestImage(parent: model.Element, offset: number): model.Element | null {
	const before = parent.getChildAtOffset(Math.max(0, offset - 1));
	const after = parent.getChildAtOffset(offset);
	for (const candidate of [before, after]) {
		if (candidate instanceof model.Element && (candidate.name === IMAGE_BLOCK || candidate.name === IMAGE_INLINE))
			return candidate;
	}
	return null;
}

function normalizeProgress(progress: ImageUploadProgress): number | null {
	if (typeof progress.percent === 'number' && Number.isFinite(progress.percent)) {
		return Math.max(0, Math.min(100, Math.round(progress.percent)));
	}
	if (
		typeof progress.loaded === 'number' &&
		typeof progress.total === 'number' &&
		Number.isFinite(progress.loaded) &&
		Number.isFinite(progress.total) &&
		progress.total > 0
	) {
		return Math.max(0, Math.min(100, Math.round((progress.loaded / progress.total) * 100)));
	}
	return null;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function isUnsupportedFileError(error: unknown): boolean {
	const message = errorMessage(error);
	return /unsupported|not allowed|accepts image files only|invalid image type/i.test(message);
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | typeof ABORTED_CONFIRMATION> {
	if (signal.aborted) return Promise.resolve(ABORTED_CONFIRMATION);
	return new Promise((resolve, reject) => {
		const onAbort = () => resolve(ABORTED_CONFIRMATION);
		signal.addEventListener('abort', onAbort, { once: true });
		promise.then(
			value => {
				signal.removeEventListener('abort', onAbort);
				resolve(value);
			},
			error => {
				signal.removeEventListener('abort', onAbort);
				reject(error);
			},
		);
	});
}
