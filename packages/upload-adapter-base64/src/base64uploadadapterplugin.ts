// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ImageEditing } from '@editor-clone/image';
import { readBase64UploadAdapterConfig, type Base64UploadAdapterConfig } from './base64uploadadapterconfig.js';
import { createBase64UploadAdapterFactory, isBase64UploadAdapterFactory } from './base64uploadadapterfactory.js';

/** Installs the base64 image upload adapter and rejects competing upload adapters. */
export default class Base64UploadAdapter extends Plugin {
	static override readonly pluginName = 'Base64UploadAdapter';
	static override readonly requires = [ImageEditing];

	override init(): void {
		this.editor.config.define({
			base64UploadAdapter: {
				enabled: true,
				maxBytes: undefined,
				allowedMimeTypes: undefined,
				inferAltFromFilename: false,
			} satisfies Base64UploadAdapterConfig,
		});
	}

	override afterInit(): void {
		const config = readBase64UploadAdapterConfig(this.editor.config.get('base64UploadAdapter'));
		if (!config.enabled) return;

		const existing = this.editor.config.get('image.upload.adapter');
		if (existing && !isBase64UploadAdapterFactory(existing)) {
			throw new Error('Base64UploadAdapter conflicts with an existing image.upload.adapter');
		}
		if (!existing) this.editor.config.set('image.upload.adapter', createBase64UploadAdapterFactory(config));
	}
}
