// SPDX-License-Identifier: MIT

import { type ImageUploadAdapter, type ImageUploadContext } from '@editor-clone/image';
import type { NormalizedUploadcareLikeAdapterConfig } from './uploadcarelikeconfig.js';
import type { UploadcareLikeImageUploadResult } from './uploadcarelikeutils.js';
import { createUploadcareLikeImageResult } from './uploadcarelikeutils.js';
import type { UploadcareLikeProvider } from './types.js';

/** Uploads an image through a third-party-style provider and returns CDN-ready image attributes. */
export class UploadcareLikeImageUploadAdapter implements ImageUploadAdapter {
	constructor(
		private readonly _context: ImageUploadContext,
		private readonly _config: NormalizedUploadcareLikeAdapterConfig,
		private readonly _provider: UploadcareLikeProvider,
	) {}

	async upload(): Promise<UploadcareLikeImageUploadResult> {
		const { file, signal } = this._context;
		assertAllowedImage(file, this._config);
		if (signal.aborted) throw new Error('Uploadcare-like upload aborted');
		this._context.update({ loaded: 0, total: file.size, percent: 0 });
		const asset = await this._provider.uploadFile({
			file,
			publicKey: this._config.publicKey,
			signal,
			update: progress => this._context.update(progress),
		});
		if (signal.aborted) throw new Error('Uploadcare-like upload aborted');
		const result = createUploadcareLikeImageResult(asset, this._config);
		this._context.update({ loaded: file.size, total: file.size, percent: 100 });
		return result;
	}
}

export function assertAllowedImage(file: File, config: NormalizedUploadcareLikeAdapterConfig): void {
	if (!file.type.startsWith('image/')) throw new Error('Uploadcare-like adapter accepts image files only');
	const type = file.type.toLowerCase();
	if (!config.allowedMimeTypes.includes(type)) throw new Error(`Unsupported image type: ${file.type}`);
	if (file.size > config.maxBytes) {
		throw new Error(
			`Image is too large for uploadcare-like upload (${file.size} bytes > ${config.maxBytes} bytes)`,
		);
	}
}
