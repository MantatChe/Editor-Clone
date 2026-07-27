// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import FontDropdownView from './fontdropdownview.js';
import { normalizeFontFamily } from './fontutils.js';
import { readFontDropdownOptions } from './fontuiutils.js';
import FontFamilyEditing from './fontfamilyediting.js';

/** Registers the `fontFamily` toolbar dropdown. */
export default class FontFamilyUI extends Plugin {
	static override readonly pluginName = 'FontFamilyUI';
	static override readonly requires = [FontFamilyEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('fontFamily');
		if (!command) return;

		ui.componentFactory.add('fontFamily', locale => {
			const dropdown = new FontDropdownView(
				locale,
				readFontDropdownOptions(editor, 'font.family.options', normalizeFontFamily),
			);
			dropdown.set({ label: editor.t('Font family'), class: 'ck-font-family-dropdown' });
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.bind('value').to(command, 'value', value => (typeof value === 'string' ? value : ''));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('fontFamily', { value });
			});
			return dropdown;
		});
	}
}
