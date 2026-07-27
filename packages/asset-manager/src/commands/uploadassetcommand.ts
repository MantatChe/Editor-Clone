// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { createAssetImageAttributes } from '../assetutils.js';
import type { AssetRepository } from '../assetrepository.js';
import type { AssetRecord } from '../types.js';

export interface UploadAssetCommandOptions {
	readonly file?: File;
	readonly category?: string;
	readonly alt?: string;
	readonly insert?: boolean;
	readonly inline?: boolean;
	readonly sizes?: string;
}

export default class UploadAssetCommand extends Command {
	constructor(private readonly _repository: AssetRepository) {
		super();
	}

	override async execute(options: UploadAssetCommandOptions = {}): Promise<AssetRecord | null> {
		const editor = this.editor;
		const file = options.file;
		if (!editor || !(file instanceof File) || !file.type.startsWith('image/')) return null;
		const asset = await this._repository.upload({ file, category: options.category, alt: options.alt });
		if (options.insert !== false) {
			editor.execute('insertImage', {
				...createAssetImageAttributes(asset, { alt: options.alt, sizes: options.sizes }),
				inline: options.inline,
			});
		}
		return asset;
	}
}
