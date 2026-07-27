// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import LineHeightEditing from './lineheightediting.js';
import LineHeightDropdownView from './lineheightdropdownview.js';
import { DEFAULT_LINE_HEIGHT_VALUE } from './constants.js';
import { readLineHeightOptions } from './lineheightconfig.js';

/** Registers the `lineHeight` toolbar dropdown. */
export default class LineHeightUI extends Plugin {
	static override readonly pluginName = 'LineHeightUI';
	static override readonly requires = [LineHeightEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('lineHeight');
		if (!command) return;

		ui.componentFactory.add('lineHeight', locale => {
			const dropdown = new LineHeightDropdownView(locale, readLineHeightOptions(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value => (typeof value === 'string' ? value : DEFAULT_LINE_HEIGHT_VALUE));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('lineHeight', { value });
			});
			return dropdown;
		});
	}
}
