// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { TEXT_PART_LANGUAGE_COMMAND } from './constants.js';
import TextPartLanguageEditing from './textpartlanguageediting.js';
import TextPartLanguageDropdownView from './textpartlanguagedropdownview.js';
import { readTextPartLanguageOptions } from './textpartlanguageconfig.js';

/** Registers the text language toolbar dropdown. */
export default class TextPartLanguageUI extends Plugin {
	static override readonly pluginName = 'TextPartLanguageUI';
	static override readonly requires = [TextPartLanguageEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(TEXT_PART_LANGUAGE_COMMAND);
		if (!command) return;

		ui.componentFactory.add(TEXT_PART_LANGUAGE_COMMAND, locale => {
			const rawIcon = editor.config.get('textPartLanguage.icon');
			const icon = typeof rawIcon === 'string' && rawIcon.trim() ? rawIcon : null;
			const dropdown = new TextPartLanguageDropdownView(locale, readTextPartLanguageOptions(editor), icon);
			dropdown.set({ label: editor.t('Text language') });
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.bind('value').to(command, 'value');
			dropdown.on('execute', (_info, language) => {
				if (editor.editing.view.isComposing) return;
				editor.execute(TEXT_PART_LANGUAGE_COMMAND, { language });
			});
			return dropdown;
		});
	}
}
