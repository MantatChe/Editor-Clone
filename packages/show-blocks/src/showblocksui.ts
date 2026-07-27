// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { SHOW_BLOCKS_COMMAND, SHOW_BLOCKS_ICON } from './constants.js';
import ShowBlocksEditing from './showblocksediting.js';

/** Registers the show blocks toolbar toggle. */
export default class ShowBlocksUI extends Plugin {
	static override readonly pluginName = 'ShowBlocksUI';
	static override readonly requires = [ShowBlocksEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(SHOW_BLOCKS_COMMAND);
		if (!ui || !command) return;

		const label = editor.t('Show blocks');
		ui.componentFactory.add(SHOW_BLOCKS_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: SHOW_BLOCKS_ICON,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(SHOW_BLOCKS_COMMAND);
			});
			return button;
		});
	}
}
