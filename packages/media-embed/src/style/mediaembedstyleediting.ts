// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import MediaEmbedEditing from '../mediaembedediting.js';
import { MEDIA_EMBED_MODEL } from '../constants.js';
import { MEDIA_EMBED_STYLE, MEDIA_EMBED_STYLE_COMMAND } from './constants.js';
import MediaEmbedStyleCommand from './mediaembedstylecommand.js';
import { readMediaEmbedStyleDefinitions } from './mediaembedstyleconfig.js';
import { registerMediaEmbedStyleDowncast } from './mediaembedstyleconversion.js';

/** Registers mediaEmbedStyle schema, conversion, and command for media embeds. */
export default class MediaEmbedStyleEditing extends Plugin {
	static override readonly pluginName = 'MediaEmbedStyleEditing';
	static override readonly requires = [MediaEmbedEditing];

	override init(): void {
		const editor = this.editor;
		const definitions = readMediaEmbedStyleDefinitions(editor);
		editor.config.define({ mediaEmbed: { styles: definitions } });

		if (editor.model.schema.isRegistered(MEDIA_EMBED_MODEL)) {
			editor.model.schema.extend(MEDIA_EMBED_MODEL, { allowAttributes: MEDIA_EMBED_STYLE });
		}

		registerMediaEmbedStyleDowncast(editor.conversion.dataDowncast, editor.conversion.editingDowncast, definitions);
		editor.addCommand(MEDIA_EMBED_STYLE_COMMAND, new MediaEmbedStyleCommand());
	}
}
