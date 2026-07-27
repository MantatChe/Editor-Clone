// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import ColorDropdownView from './colordropdownview.js';
import { normalizeCssColorForFormat } from './colorutils.js';
import { readColorDropdownOptions, readColorPickerFormat } from './coloroptions.js';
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
			const format = readColorPickerFormat(editor, 'color.fontColor');
			const dropdown = new ColorDropdownView(
				locale,
				readColorDropdownOptions(editor, 'color.fontColor.options', value => normalizeCssColorForFormat(value, format)),
				{ allowCustomColor: true },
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
