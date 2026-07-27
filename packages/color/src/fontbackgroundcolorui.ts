// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import ColorDropdownView from './colordropdownview.js';
import { normalizeCssColor } from './colorutils.js';
import { readColorDropdownOptions } from './coloroptions.js';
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
			const dropdown = new ColorDropdownView(
				locale,
				readColorDropdownOptions(editor, 'color.fontBackgroundColor.options', normalizeCssColor),
				{ allowCustomColor: true },
			);
			dropdown.set({ label: editor.t('Background color'), class: 'ck-font-background-color-dropdown' });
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
