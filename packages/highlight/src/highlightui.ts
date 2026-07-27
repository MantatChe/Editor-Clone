// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ColorDropdownView } from '@editor-clone/color';
import HighlightEditing, { modelToDropdownOptions } from './highlightediting.js';
import { readHighlightOptions } from './highlightutils.js';

/** Registers the `highlight` toolbar dropdown. */
export default class HighlightUI extends Plugin {
	static override readonly pluginName = 'HighlightUI';
	static override readonly requires = [HighlightEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('highlight');
		if (!command) return;

		ui.componentFactory.add('highlight', locale => {
			const dropdown = new ColorDropdownView(locale, modelToDropdownOptions(readHighlightOptions(editor)));
			dropdown.set({ label: editor.t('Highlight'), class: 'ck-highlight-dropdown' });
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.bind('value').to(command, 'value', value => (typeof value === 'string' ? value : ''));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('highlight', { value });
			});
			return dropdown;
		});
	}
}
