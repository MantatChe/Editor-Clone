// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { CODE_ICON_SVG } from './codeicon.js';
import CodeEditing from './codeediting.js';

/**
 * Registers the `code` toolbar toggle bound to the `code` command.
 */
export default class CodeUI extends Plugin {
	static override readonly pluginName = 'CodeUI';
	static override readonly requires = [CodeEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('code');
		if (!command) return;

		const label = editor.t('Code');

		ui.componentFactory.add('code', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: CODE_ICON_SVG,
				tooltip: label,
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('code');
			});

			return button;
		});
	}
}
