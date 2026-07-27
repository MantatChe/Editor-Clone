// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import IndentEditing from './indentediting.js';
import { INDENT_ICON_SVG, OUTDENT_ICON_SVG } from './indenticons.js';

/** Registers the `indent` and `outdent` toolbar buttons. */
export default class IndentUI extends Plugin {
	static override readonly pluginName = 'IndentUI';
	static override readonly requires = [IndentEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		this._addButton('indent', editor.t('Increase indent'), INDENT_ICON_SVG);
		this._addButton('outdent', editor.t('Decrease indent'), OUTDENT_ICON_SVG);
	}

	private _addButton(commandName: 'indent' | 'outdent', label: string, icon: string): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(commandName);
		if (!ui || !command) return;
		ui.componentFactory.add(commandName, locale => {
			const button = new ButtonView(locale);
			button.set({ label, icon, tooltip: label });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(commandName);
			});
			return button;
		});
	}
}
