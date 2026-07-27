// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { NormalizedUploadcareLikeAdapterConfig } from '../uploadcarelikeconfig.js';
import { createUploadcareLikeImageResult, type UploadcareLikeImageUploadResult } from '../uploadcarelikeutils.js';
import type { UploadcareLikeAsset, UploadcareLikeProvider } from '../types.js';

export interface OpenUploadcareLikePickerOptions {
	readonly inline?: boolean;
	readonly alt?: string;
	readonly sizes?: string;
	readonly signal?: AbortSignal;
}

export type OpenUploadcareLikePickerResult = UploadcareLikeImageUploadResult | File | null;

export default class OpenUploadcareLikePickerCommand extends Command {
	constructor(
		private readonly _config: NormalizedUploadcareLikeAdapterConfig,
		private readonly _provider: UploadcareLikeProvider | null,
	) {
		super();
	}

	override async execute(options: OpenUploadcareLikePickerOptions = {}): Promise<OpenUploadcareLikePickerResult> {
		const editor = this.editor;
		if (!editor) return null;
		const controller = new AbortController();
		const signal = options.signal ?? controller.signal;
		const selected = this._config.picker
			? await this._config.picker({ publicKey: this._config.publicKey, signal })
			: await this._provider?.openPicker?.({ publicKey: this._config.publicKey, signal });
		if (!selected) return null;
		if (selected instanceof File) {
			await editor.execute('uploadImage', { file: selected, inline: options.inline, alt: options.alt });
			return selected;
		}
		const result = createUploadcareLikeImageResult(selected as UploadcareLikeAsset, this._config);
		editor.execute('insertImage', {
			src: result.src,
			alt: options.alt ?? result.alt,
			srcset: result.srcset,
			sizes: options.sizes ?? result.sizes,
			inline: options.inline,
		});
		return result;
	}
}
