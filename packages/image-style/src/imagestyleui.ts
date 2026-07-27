// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { DEFAULT_IMAGE_STYLE_VALUE } from './constants.js';
import { readImageStyleDefinitions } from './imagestyleconfig.js';
import ImageStyleDropdownView from './imagestyledropdownview.js';
import ImageStyleEditing from './imagestyleediting.js';

/** Registers the `imageStyle` toolbar dropdown. */
export default class ImageStyleUI extends Plugin {
	static override readonly pluginName = 'ImageStyleUI';
	static override readonly requires = [ImageStyleEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('imageStyle');
		if (!command) return;

		ui.componentFactory.add('imageStyle', locale => {
			const dropdown = new ImageStyleDropdownView(locale, readImageStyleDefinitions(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value => (typeof value === 'string' ? value : DEFAULT_IMAGE_STYLE_VALUE));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('imageStyle', { value });
			});
			return dropdown;
		});
	}
}
