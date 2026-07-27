// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import { INSERT_ADMONITION_COMMAND } from './constants.js';
import AdmonitionEditing from './admonitionediting.js';
import { ADMONITION_ICON_SVG } from './admonitionicon.js';

/** Registers the `insertAdmonition` toolbar button. */
export default class AdmonitionUI extends Plugin {
	static override readonly pluginName = 'AdmonitionUI';
	static override readonly requires = [AdmonitionEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(INSERT_ADMONITION_COMMAND);
		if (!command) return;

		ui.componentFactory.add(INSERT_ADMONITION_COMMAND, locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Admonition');
			button.set({ label, icon: ADMONITION_ICON_SVG, tooltip: label });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(INSERT_ADMONITION_COMMAND);
			});
			return button;
		});
	}
}
