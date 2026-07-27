// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import FontDropdownView from './fontdropdownview.js';
import { normalizeColor } from './fontutils.js';
import { readFontDropdownOptions } from './fontuiutils.js';
import FontBackgroundColorEditing from './fontbackgroundcolorediting.js';

/** Registers the `fontBackgroundColor` toolbar dropdown. */
export default class FontBackgroundColorUI extends Plugin {
	static override readonly pluginName = 'FontBackgroundColorUI';
	static override readonly requires = [FontBackgroundColorEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('fontBackgroundColor');
		if (!command) return;

		ui.componentFactory.add('fontBackgroundColor', locale => {
			const dropdown = new FontDropdownView(
				locale,
				readFontDropdownOptions(editor, 'font.backgroundColor.options', normalizeColor),
			);
			dropdown.set({ label: editor.t('Highlight'), class: 'ck-font-bg-color-dropdown' });
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.bind('value').to(command, 'value', value => (typeof value === 'string' ? value : ''));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('fontBackgroundColor', { value });
			});
			return dropdown;
		});
	}
}
