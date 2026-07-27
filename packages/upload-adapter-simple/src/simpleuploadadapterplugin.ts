// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ImageEditing } from '@editor-clone/image';
import { readSimpleUploadAdapterConfig, type SimpleUploadAdapterConfig } from './simpleuploadadapterconfig.js';
import { createSimpleUploadAdapterFactory, isSimpleUploadAdapterFactory } from './simpleuploadadapterfactory.js';

/** Installs the simple multipart image upload adapter and rejects competing upload adapters. */
export default class SimpleUploadAdapter extends Plugin {
	static override readonly pluginName = 'SimpleUploadAdapter';
	static override readonly requires = [ImageEditing];

	override init(): void {
		this.editor.config.define({
			simpleUploadAdapter: {
				enabled: true,
				uploadUrl: undefined,
				fieldName: undefined,
				headers: undefined,
				withCredentials: false,
				maxBytes: undefined,
				allowedMimeTypes: undefined,
				extraFormData: undefined,
			} satisfies SimpleUploadAdapterConfig,
		});
	}

	override afterInit(): void {
		const config = readSimpleUploadAdapterConfig(this.editor.config.get('simpleUploadAdapter'));
		if (!config.enabled) return;

		const existing = this.editor.config.get('image.upload.adapter');
		if (existing && !isSimpleUploadAdapterFactory(existing)) {
			throw new Error('SimpleUploadAdapter conflicts with an existing image.upload.adapter');
		}
		if (!existing) {
			if (!config.uploadUrl) throw new Error('SimpleUploadAdapter requires simpleUploadAdapter.uploadUrl');
			this.editor.config.set('image.upload.adapter', createSimpleUploadAdapterFactory(config));
		}
	}
}
