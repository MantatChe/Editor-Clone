// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { readSpecialCharactersConfig } from './config.js';
import { SPECIAL_CHARACTERS_COMMAND } from './charactersets.js';
import SpecialCharactersDialogView from './specialcharactersdialogview.js';
import SpecialCharactersEditing from './specialcharactersediting.js';

/** Registers the special characters toolbar dialog. */
export default class SpecialCharactersUI extends Plugin {
	static override readonly pluginName = 'SpecialCharactersUI';
	static override readonly requires = [SpecialCharactersEditing];

	override init(): void {
		const editor = this.editor;
		const config = readSpecialCharactersConfig(editor);
		if (!config.enabled) return;

		const ui = getEditorUI(editor);
		const command = editor.commands.get(SPECIAL_CHARACTERS_COMMAND);
		if (!ui || !command) return;

		ui.componentFactory.add(SPECIAL_CHARACTERS_COMMAND, locale => {
			const dialog = new SpecialCharactersDialogView(locale, {
				buttonLabel: config.buttonLabel === 'Special characters' ? undefined : config.buttonLabel,
				showIcon: config.showIcon,
			});
			dialog.setCharacterSets(config.sets);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.on('insert', (_info, character) => {
				if (editor.editing.view.isComposing || !command.isEnabled) return;
				editor.execute(SPECIAL_CHARACTERS_COMMAND, { character: String(character) });
			});
			return dialog;
		});
	}
}
