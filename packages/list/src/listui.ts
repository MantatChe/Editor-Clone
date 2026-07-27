// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import DefinitionListEditing from './definitionlistediting.js';
import ListEditing from './listediting.js';

const BULLETED_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><circle cx="5" cy="6" r="1.4" fill="currentColor"/><circle cx="5" cy="10" r="1.4" fill="currentColor"/><circle cx="5" cy="14" r="1.4" fill="currentColor"/><path d="M8 6h8M8 10h8M8 14h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const NUMBERED_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M4 5h2v5M4 10h3M4 14h3l-3 3h3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 6h7M9 10h7M9 15h7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const DEFINITION_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M3 4h6M5 8h12M5 11h9M3 15h6M5 18h12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

/** Registers list toolbar toggle buttons. */
export default class ListUI extends Plugin {
	static override readonly pluginName = 'ListUI';
	static override readonly requires = [ListEditing, DefinitionListEditing];

	override init(): void {
		this._addButton('bulletedList', this.editor.t('Bulleted list'), BULLETED_ICON);
		this._addButton('numberedList', this.editor.t('Numbered list'), NUMBERED_ICON);
		this._addButton('definitionList', this.editor.t('Definition list'), DEFINITION_ICON);
	}

	private _addButton(
		commandName: 'bulletedList' | 'numberedList' | 'definitionList',
		label: string,
		icon: string,
	): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(commandName);
		if (!ui || !command) return;
		ui.componentFactory.add(commandName, locale => {
			const button = new ToggleButtonView(locale);
			button.set({ label, icon, tooltip: label, isToggleable: true });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(commandName);
			});
			return button;
		});
	}
}
