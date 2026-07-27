// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import HeadingDropdownView from './headingdropdownview.js';
import HeadingEditing from './headingediting.js';
import { readHeadingOptions } from './headingconfig.js';

/** Registers the `heading` toolbar dropdown. */
export default class HeadingUI extends Plugin {
	static override readonly pluginName = 'HeadingUI';
	static override readonly requires = [HeadingEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('heading');
		if (!command) return;

		ui.componentFactory.add('heading', locale => {
			const dropdown = new HeadingDropdownView(locale, readHeadingOptions(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.bind('value').to(command, 'value', value => (typeof value === 'string' ? value : 'paragraph'));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('heading', { value });
			});
			return dropdown;
		});
	}
}
