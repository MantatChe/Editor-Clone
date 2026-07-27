// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import SubscriptEditing from './subscriptediting.js';
import { SUBSCRIPT_ICON_SVG } from './subscripticon.js';

/** Registers the `subscript` toolbar toggle bound to the `subscript` command. */
export default class SubscriptUI extends Plugin {
	static override readonly pluginName = 'SubscriptUI';
	static override readonly requires = [SubscriptEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('subscript');
		if (!command) return;

		const label = editor.t('Subscript');

		ui.componentFactory.add('subscript', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: SUBSCRIPT_ICON_SVG,
				tooltip: label,
				keystroke: '',
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('subscript');
			});

			return button;
		});
	}
}
