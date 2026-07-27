// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { createAssetImageAttributes } from '../assetutils.js';
import type { AssetRepository } from '../assetrepository.js';
import type { AssetRecord } from '../types.js';

export interface InsertAssetImageOptions {
	readonly asset?: AssetRecord;
	readonly assetId?: string;
	readonly inline?: boolean;
	readonly alt?: string;
	readonly sizes?: string;
}

export default class InsertAssetImageCommand extends Command {
	constructor(private readonly _repository: AssetRepository) {
		super();
	}

	override execute(options: InsertAssetImageOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const asset = options.asset ?? (options.assetId ? this._repository.getAsset(options.assetId) : null);
		if (!asset) return;
		editor.execute('insertImage', {
			...createAssetImageAttributes(asset, { alt: options.alt, sizes: options.sizes }),
			inline: options.inline,
		});
	}
}
