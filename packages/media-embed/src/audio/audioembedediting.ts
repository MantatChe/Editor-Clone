// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { installMediaEmbedStyles } from '../mediaembedstyles.js';
import {
	AUDIO_ASSET_ID_ATTRIBUTE,
	AUDIO_EMBED_COMMAND,
	AUDIO_EMBED_MODEL,
	AUDIO_MIME_TYPE_ATTRIBUTE,
	AUDIO_SOURCE_ATTRIBUTE,
	AUDIO_TITLE_ATTRIBUTE,
} from './constants.js';
import InsertAudioEmbedCommand from './insertaudioembedcommand.js';
import {
	registerAudioEmbedDataDowncast,
	registerAudioEmbedEditingDowncast,
	registerAudioEmbedUpcast,
} from './audioembedconversion.js';
import type { AudioEmbedConfig } from './audioembedutils.js';

/** Registers audio embed schema, conversion, config defaults, and command. */
export default class AudioEmbedEditing extends Plugin {
	static override readonly pluginName = 'AudioEmbedEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		installMediaEmbedStyles();
		editor.config.define({
			mediaEmbed: {
				audio: {
					dataOutput: 'semantic',
					preload: 'metadata',
					assetUrlResolver: null,
				} satisfies AudioEmbedConfig,
			},
		});

		editor.model.schema.register(AUDIO_EMBED_MODEL, {
			inheritAllFrom: '$blockObject',
			allowAttributes: [
				AUDIO_SOURCE_ATTRIBUTE,
				AUDIO_ASSET_ID_ATTRIBUTE,
				AUDIO_MIME_TYPE_ATTRIBUTE,
				AUDIO_TITLE_ATTRIBUTE,
			],
		});

		registerAudioEmbedUpcast(editor);
		registerAudioEmbedDataDowncast(editor.conversion.dataDowncast, editor);
		registerAudioEmbedEditingDowncast(editor.conversion.editingDowncast, editor);
		editor.addCommand(AUDIO_EMBED_COMMAND, new InsertAudioEmbedCommand());
	}
}
