// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ToggleButtonView } from '@editor-clone/ui';
import { UNDERLINE_ICON_SVG } from './underlineicon.js';
import UnderlineEditing from './underlineediting.js';

/**
 * Registers the `underline` toolbar toggle bound to the `underline` command.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/button/
 */
export default class UnderlineUI extends Plugin {
	static override readonly pluginName = 'UnderlineUI';
	static override readonly requires = [UnderlineEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('underline');
		if (!command) return;

		const keystrokeLabel = getEnvKeystroke('Ctrl+U');
		const label = editor.t('Underline');

		ui.componentFactory.add('underline', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: UNDERLINE_ICON_SVG,
				tooltip: `${label} (${keystrokeLabel})`,
				keystroke: 'Ctrl+U',
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('underline');
			});

			return button;
		});
	}
}
