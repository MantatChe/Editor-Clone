// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ToggleButtonView } from '@editor-clone/ui';
import { STRIKETHROUGH_ICON_SVG } from './strikethroughicon.js';
import StrikethroughEditing from './strikethroughediting.js';

/**
 * Registers the `strikethrough` toolbar toggle bound to the `strikethrough` command.
 */
export default class StrikethroughUI extends Plugin {
	static override readonly pluginName = 'StrikethroughUI';
	static override readonly requires = [StrikethroughEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('strikethrough');
		if (!command) return;

		const keystrokeLabel = getEnvKeystroke('Ctrl+Shift+X');
		const label = editor.t('Strikethrough');

		ui.componentFactory.add('strikethrough', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: STRIKETHROUGH_ICON_SVG,
				tooltip: `${label} (${keystrokeLabel})`,
				keystroke: 'Ctrl+Shift+X',
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('strikethrough');
			});

			return button;
		});
	}
}
