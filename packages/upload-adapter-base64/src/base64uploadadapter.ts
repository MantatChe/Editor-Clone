// SPDX-License-Identifier: MIT

import {
	normalizeImageSource,
	type ImageUploadAdapter,
	type ImageUploadContext,
	type ImageUploadResult,
} from '@editor-clone/image';
import { type NormalizedBase64UploadAdapterConfig } from './base64uploadadapterconfig.js';

/** Converts an image File to a base64 data URL for the image upload pipeline. */
export class Base64ImageUploadAdapter implements ImageUploadAdapter {
	private _reader: FileReader | null = null;

	constructor(
		private readonly _context: ImageUploadContext,
		private readonly _config: NormalizedBase64UploadAdapterConfig,
	) {}

	async upload(): Promise<ImageUploadResult> {
		const { file, signal } = this._context;
		assertAllowedImage(file, this._config);
		if (signal.aborted) throw new Error('Base64 upload aborted');
		this._context.update({ loaded: 0, total: file.size, percent: 0 });
		const src = await this._readAsDataUrl(file, signal);
		if (signal.aborted) throw new Error('Base64 upload aborted');
		const safeSrc = normalizeImageSource(src);
		if (!safeSrc) throw new Error('Base64 upload produced an unsafe image source');
		this._context.update({ loaded: file.size, total: file.size, percent: 100 });
		const alt = this._config.inferAltFromFilename ? inferAltFromFilename(file.name) : undefined;
		return alt ? { src: safeSrc, alt } : { src: safeSrc };
	}

	abort(): void {
		this._reader?.abort();
	}

	private _readAsDataUrl(file: File, signal: AbortSignal): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			this._reader = reader;
			let settled = false;

			const finish = (callback: () => void): void => {
				if (settled) return;
				settled = true;
				signal.removeEventListener('abort', onAbort);
				this._reader = null;
				callback();
			};
			const onAbort = (): void => {
				try {
					reader.abort();
				} catch {
					// Some DOM implementations throw if aborting an already-finished reader.
				}
				finish(() => reject(new Error('Base64 upload aborted')));
			};

			reader.addEventListener('progress', event => {
				this._context.update({ loaded: event.loaded, total: event.total });
			});
			reader.addEventListener('load', () => finish(() => resolve(String(reader.result ?? ''))));
			reader.addEventListener('error', () => finish(() => reject(new Error('Failed to read image file'))));
			reader.addEventListener('abort', () => finish(() => reject(new Error('Base64 upload aborted'))));
			signal.addEventListener('abort', onAbort, { once: true });

			if (signal.aborted) {
				onAbort();
				return;
			}
			reader.readAsDataURL(file);
		});
	}
}

export function assertAllowedImage(file: File, config: NormalizedBase64UploadAdapterConfig): void {
	if (!file.type.startsWith('image/')) throw new Error('Base64 upload adapter accepts image files only');
	const type = file.type.toLowerCase();
	if (!config.allowedMimeTypes.includes(type)) throw new Error(`Unsupported image type: ${file.type}`);
	if (file.size > config.maxBytes) {
		throw new Error(`Image is too large for base64 upload (${file.size} bytes > ${config.maxBytes} bytes)`);
	}
}

function inferAltFromFilename(filename: string): string | undefined {
	const withoutExtension = filename
		.replace(/\.[^.]+$/u, '')
		.replace(/[-_]+/gu, ' ')
		.trim();
	return withoutExtension ? withoutExtension.slice(0, 1000) : undefined;
}
