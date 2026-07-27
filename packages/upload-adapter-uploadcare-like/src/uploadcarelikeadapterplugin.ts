// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ImageEditing } from '@editor-clone/image';
import OpenUploadcareLikePickerCommand from './commands/openuploadcarelikepickercommand.js';
import {
	createUploadcareLikeAdapterFactory,
	createUploadcareLikeProvider,
	isUploadcareLikeAdapterFactory,
} from './uploadcarelikefactory.js';
import { readUploadcareLikeAdapterConfig, type UploadcareLikeAdapterConfig } from './uploadcarelikeconfig.js';

/** Installs a third-party-style upload adapter and optional picker command. */
export default class UploadcareLikeAdapter extends Plugin {
	static override readonly pluginName = 'UploadcareLikeAdapter';
	static override readonly requires = [ImageEditing];

	override init(): void {
		this.editor.config.define({
			uploadcareLikeAdapter: {
				enabled: true,
				apiBaseUrl: undefined,
				cdnBaseUrl: undefined,
				publicKey: undefined,
				headers: undefined,
				withCredentials: false,
				maxBytes: undefined,
				allowedMimeTypes: undefined,
				transformations: undefined,
				defaultSizes: undefined,
				provider: undefined,
				picker: undefined,
			} satisfies UploadcareLikeAdapterConfig,
		});
	}

	override afterInit(): void {
		const rawConfig = this.editor.config.get('uploadcareLikeAdapter') as UploadcareLikeAdapterConfig;
		const config = readUploadcareLikeAdapterConfig(rawConfig);
		if (!config.enabled) return;

		const existing = this.editor.config.get('image.upload.adapter');
		if (existing && !isUploadcareLikeAdapterFactory(existing)) {
			throw new Error('UploadcareLikeAdapter conflicts with an existing image.upload.adapter');
		}
		const provider = config.provider || config.apiBaseUrl ? createUploadcareLikeProvider(rawConfig) : null;
		this.editor.addCommand('openUploadcareLikePicker', new OpenUploadcareLikePickerCommand(config, provider));
		if (!existing) this.editor.config.set('image.upload.adapter', createUploadcareLikeAdapterFactory(rawConfig));
	}
}
