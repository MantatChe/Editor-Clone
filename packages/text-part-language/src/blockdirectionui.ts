// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import BlockDirectionDropdownView from './blockdirectiondropdownview.js';
import BlockDirectionEditing from './blockdirectionediting.js';
import { BLOCK_DIRECTION_COMMAND, DEFAULT_BLOCK_DIRECTION_VALUE } from './constants.js';

/** Registers the block writing-direction toolbar selector. */
export default class BlockDirectionUI extends Plugin {
	static override readonly pluginName = 'BlockDirectionUI';
	static override readonly requires = [BlockDirectionEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(BLOCK_DIRECTION_COMMAND);
		if (!ui || !command) return;

		ui.componentFactory.add(BLOCK_DIRECTION_COMMAND, locale => {
			const dropdown = new BlockDirectionDropdownView(locale);
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value =>
					value === 'ltr' || value === 'rtl' ? value : DEFAULT_BLOCK_DIRECTION_VALUE,
				);
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute(BLOCK_DIRECTION_COMMAND, { value });
			});
			return dropdown;
		});
	}
}
