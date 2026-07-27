// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { DEFAULT_LIST_STYLE_VALUE } from './constants.js';
import { readListStyleOptions } from './liststyleconfig.js';
import ListStyleDropdownView from './liststyledropdownview.js';
import ListStyleEditing from './liststyleediting.js';

/** Registers the `listStyle` toolbar dropdown. */
export default class ListStyleUI extends Plugin {
	static override readonly pluginName = 'ListStyleUI';
	static override readonly requires = [ListStyleEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('listStyle');
		if (!command) return;

		ui.componentFactory.add('listStyle', locale => {
			command.refresh();
			const dropdown = new ListStyleDropdownView(locale, readListStyleOptions(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value => (typeof value === 'string' ? value : DEFAULT_LIST_STYLE_VALUE));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('listStyle', { value });
			});
			return dropdown;
		});
	}
}
