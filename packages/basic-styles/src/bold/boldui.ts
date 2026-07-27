// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ToggleButtonView } from '@editor-clone/ui';
import { BOLD_ICON_SVG } from './boldicon.js';
import BoldEditing from './boldediting.js';

/**
 * Registers the `bold` toolbar toggle bound to the `bold` command.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/button/
 */
export default class BoldUI extends Plugin {
	static override readonly pluginName = 'BoldUI';
	static override readonly requires = [BoldEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('bold');
		if (!command) return;

		const keystrokeLabel = getEnvKeystroke('Ctrl+B');
		const label = editor.t('Bold');

		ui.componentFactory.add('bold', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: BOLD_ICON_SVG,
				tooltip: `${label} (${keystrokeLabel})`,
				keystroke: 'Ctrl+B',
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('bold');
			});

			return button;
		});
	}
}
