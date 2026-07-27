// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import { INSERT_DETAILS_COMMAND, TOGGLE_DETAILS_COLLAPSE_COMMAND } from './constants.js';
import DetailsEditing from './detailsediting.js';
import { DETAILS_ICON_SVG } from './detailsicon.js';

/** Registers the `insertDetails` toolbar button. */
export default class DetailsUI extends Plugin {
	static override readonly pluginName = 'DetailsUI';
	static override readonly requires = [DetailsEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(INSERT_DETAILS_COMMAND);
		if (command)
			ui.componentFactory.add(INSERT_DETAILS_COMMAND, locale => {
				const button = new ButtonView(locale);
				const label = editor.t('Details');
				button.set({ label, icon: DETAILS_ICON_SVG, tooltip: label });
				button.bind('isEnabled').to(command, 'isEnabled');
				button.on('execute', () => {
					if (editor.editing.view.isComposing) return;
					editor.execute(INSERT_DETAILS_COMMAND);
				});
				return button;
			});

		const toggleCommand = editor.commands.get(TOGGLE_DETAILS_COLLAPSE_COMMAND);
		if (!toggleCommand) return;
		ui.componentFactory.add(TOGGLE_DETAILS_COLLAPSE_COMMAND, locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Toggle details collapse');
			button.set({
				label,
				icon: DETAILS_ICON_SVG,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(toggleCommand, 'isEnabled');
			button.bind('isOn').to(toggleCommand, 'value');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(TOGGLE_DETAILS_COLLAPSE_COMMAND);
			});
			return button;
		});
	}
}
