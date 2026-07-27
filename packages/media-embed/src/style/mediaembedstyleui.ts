// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { DEFAULT_MEDIA_EMBED_STYLE_VALUE, MEDIA_EMBED_STYLE_COMMAND } from './constants.js';
import { readMediaEmbedStyleDefinitions } from './mediaembedstyleconfig.js';
import MediaEmbedStyleDropdownView from './mediaembedstyledropdownview.js';
import MediaEmbedStyleEditing from './mediaembedstyleediting.js';

/** Registers the `mediaEmbedStyle` toolbar dropdown. */
export default class MediaEmbedStyleUI extends Plugin {
	static override readonly pluginName = 'MediaEmbedStyleUI';
	static override readonly requires = [MediaEmbedStyleEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(MEDIA_EMBED_STYLE_COMMAND);
		if (!command) return;

		ui.componentFactory.add(MEDIA_EMBED_STYLE_COMMAND, locale => {
			const dropdown = new MediaEmbedStyleDropdownView(locale, readMediaEmbedStyleDefinitions(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value => (typeof value === 'string' ? value : DEFAULT_MEDIA_EMBED_STYLE_VALUE));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute(MEDIA_EMBED_STYLE_COMMAND, { value });
			});
			return dropdown;
		});
	}
}
