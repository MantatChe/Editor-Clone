// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { ImageEditing } from '@editor-clone/image';
import { AssetRepository } from './assetrepository.js';
import { HttpAssetManagerClient, InMemoryAssetManagerClient } from './assetclient.js';
import InsertAssetImageCommand from './commands/insertassetimagecommand.js';
import UploadAssetCommand from './commands/uploadassetcommand.js';
import type { AssetManagerConfig } from './types.js';

/** Registers asset-manager repository and image insertion/upload commands. */
export default class AssetManagerEditing extends Plugin {
	static override readonly pluginName = 'AssetManagerEditing';
	static override readonly requires = [ImageEditing];

	readonly repository: AssetRepository;

	constructor(editor: Editor) {
		super(editor);
		const config = readAssetManagerConfig(editor.config.get('assetManager'));
		const client = config.client ?? (config.endpoint ? new HttpAssetManagerClient(config.endpoint) : undefined);
		this.repository = new AssetRepository(client ?? new InMemoryAssetManagerClient());
	}

	override init(): void {
		this.editor.config.define({
			assetManager: {
				endpoint: undefined,
				client: undefined,
				container: null,
				defaultCategory: 'uncategorized',
				defaultSizes: undefined,
				autoLoad: true,
			} satisfies AssetManagerConfig,
		});
		this.editor.addCommand('insertAssetImage', new InsertAssetImageCommand(this.repository));
		this.editor.addCommand('uploadAsset', new UploadAssetCommand(this.repository));
	}
}

export function readAssetManagerConfig(raw: unknown): AssetManagerConfig {
	const value = raw && typeof raw === 'object' ? (raw as AssetManagerConfig) : {};
	return {
		endpoint: typeof value.endpoint === 'string' && value.endpoint.trim() ? value.endpoint.trim() : undefined,
		client: value.client,
		container: isHTMLElementLike(value.container) ? value.container : null,
		defaultCategory:
			typeof value.defaultCategory === 'string' && value.defaultCategory.trim()
				? value.defaultCategory.trim()
				: 'uncategorized',
		defaultSizes:
			typeof value.defaultSizes === 'string' && value.defaultSizes.trim() ? value.defaultSizes.trim() : undefined,
		autoLoad: value.autoLoad !== false,
	};
}

function isHTMLElementLike(value: unknown): value is HTMLElement {
	return (
		typeof value === 'object' &&
		value !== null &&
		'appendChild' in value &&
		'tagName' in value &&
		'nodeType' in value
	);
}
