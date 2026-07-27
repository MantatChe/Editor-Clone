// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import FontDropdownView from './fontdropdownview.js';
import { normalizeColor } from './fontutils.js';
import { readFontDropdownOptions } from './fontuiutils.js';
import FontColorEditing from './fontcolorediting.js';

/** Registers the `fontColor` toolbar dropdown. */
export default class FontColorUI extends Plugin {
	static override readonly pluginName = 'FontColorUI';
	static override readonly requires = [FontColorEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('fontColor');
		if (!command) return;

		ui.componentFactory.add('fontColor', locale => {
			const dropdown = new FontDropdownView(
				locale,
				readFontDropdownOptions(editor, 'font.color.options', normalizeColor),
			);
			dropdown.set({ label: editor.t('Font color'), class: 'ck-font-color-dropdown' });
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.bind('value').to(command, 'value', value => (typeof value === 'string' ? value : ''));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('fontColor', { value });
			});
			return dropdown;
		});
	}
}
