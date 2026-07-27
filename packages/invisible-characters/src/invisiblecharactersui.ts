// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { INVISIBLE_CHARACTERS_COMMAND } from './constants.js';
import InvisibleCharactersEditing from './invisiblecharactersediting.js';

const INVISIBLE_CHARACTERS_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M6.2 4.3h7.1" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M9.75 4.3v11.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M13.3 4.3v11.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="5.2" cy="14.8" r="1.1" fill="currentColor"/><path d="M16.1 13.1l1.4 1.4-1.4 1.4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Registers the invisible characters toolbar toggle. */
export default class InvisibleCharactersUI extends Plugin {
	static override readonly pluginName = 'InvisibleCharactersUI';
	static override readonly requires = [InvisibleCharactersEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(INVISIBLE_CHARACTERS_COMMAND);
		if (!ui || !command) return;

		const showLabel = editor.t('Show invisible characters');
		const hideLabel = editor.t('Hide invisible characters');
		ui.componentFactory.add(INVISIBLE_CHARACTERS_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label: showLabel,
				icon: INVISIBLE_CHARACTERS_ICON,
				tooltip: showLabel,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.bind('label').to(command, 'value', value => (value ? hideLabel : showLabel));
			button.bind('tooltip').to(command, 'value', value => (value ? hideLabel : showLabel));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(INVISIBLE_CHARACTERS_COMMAND);
			});
			return button;
		});
	}
}
