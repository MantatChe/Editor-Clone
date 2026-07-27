// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ToggleButtonView } from '@editor-clone/ui';
import { ITALIC_ICON_SVG } from './italicicon.js';
import ItalicEditing from './italicediting.js';

/**
 * Registers the `italic` toolbar toggle bound to the `italic` command.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/button/
 */
export default class ItalicUI extends Plugin {
	static override readonly pluginName = 'ItalicUI';
	static override readonly requires = [ItalicEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('italic');
		if (!command) return;

		const keystrokeLabel = getEnvKeystroke('Ctrl+I');
		const label = editor.t('Italic');

		ui.componentFactory.add('italic', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: ITALIC_ICON_SVG,
				tooltip: `${label} (${keystrokeLabel})`,
				keystroke: 'Ctrl+I',
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('italic');
			});

			return button;
		});
	}
}
