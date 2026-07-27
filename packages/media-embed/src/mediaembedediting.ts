// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import InsertMediaEmbedCommand from './insertmediaembedcommand.js';
import {
	MEDIA_EMBED_COMMAND,
	MEDIA_EMBED_MODEL,
	MEDIA_HTML_ATTRIBUTES,
	MEDIA_PROVIDER_ATTRIBUTE,
	MEDIA_URL_ATTRIBUTE,
} from './constants.js';
import {
	registerMediaEmbedDataDowncast,
	registerMediaEmbedEditingDowncast,
	registerMediaEmbedUpcast,
} from './embedconversion.js';
import { installMediaEmbedStyles } from './mediaembedstyles.js';
import type { MediaEmbedConfig } from './mediaproviders.js';

/** Registers media embed schema, conversion, providers config, and command. */
export default class MediaEmbedEditing extends Plugin {
	static override readonly pluginName = 'MediaEmbedEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		installMediaEmbedStyles();
		editor.config.define({
			mediaEmbed: {
				extraProviders: [],
				previewInEditing: true,
				sandboxIframes: true,
				sandboxIframeExclusions: undefined,
			} satisfies MediaEmbedConfig,
		});

		editor.model.schema.register(MEDIA_EMBED_MODEL, {
			inheritAllFrom: '$blockObject',
			allowAttributes: [MEDIA_URL_ATTRIBUTE, MEDIA_PROVIDER_ATTRIBUTE, MEDIA_HTML_ATTRIBUTES],
		});

		registerMediaEmbedUpcast(editor);
		registerMediaEmbedDataDowncast(editor.conversion.dataDowncast, editor);
		registerMediaEmbedEditingDowncast(editor.conversion.editingDowncast, editor);
		editor.addCommand(MEDIA_EMBED_COMMAND, new InsertMediaEmbedCommand());
	}
}
