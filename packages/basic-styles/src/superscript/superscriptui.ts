// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import SuperscriptEditing from './superscriptediting.js';
import { SUPERSCRIPT_ICON_SVG } from './superscripticon.js';

/** Registers the `superscript` toolbar toggle bound to the `superscript` command. */
export default class SuperscriptUI extends Plugin {
	static override readonly pluginName = 'SuperscriptUI';
	static override readonly requires = [SuperscriptEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('superscript');
		if (!command) return;

		const label = editor.t('Superscript');

		ui.componentFactory.add('superscript', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: SUPERSCRIPT_ICON_SVG,
				tooltip: label,
				keystroke: '',
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('superscript');
			});

			return button;
		});
	}
}
