// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { SHOW_BLOCKS_COMMAND } from './constants.js';
import ShowBlocksCommand from './showblockscommand.js';
import ShowBlocksController from './showblockscontroller.js';
import { installShowBlocksStyles } from './showblocksstyles.js';

/** Registers show-blocks command, stylesheet, and editing root class toggling. */
export default class ShowBlocksEditing extends Plugin {
	static override readonly pluginName = 'ShowBlocksEditing';

	readonly controller = new ShowBlocksController(this.editor);

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			showBlocks: {
				enabled: true,
			},
		});

		installShowBlocksStyles();
		editor.addCommand(SHOW_BLOCKS_COMMAND, new ShowBlocksCommand(this.controller));
	}

	override afterInit(): void {
		const showBlocksCommand = this.editor.commands.get(SHOW_BLOCKS_COMMAND);
		const sourceEditingCommand = this.editor.commands.get('sourceEditing');
		if (!(showBlocksCommand instanceof ShowBlocksCommand) || !sourceEditingCommand) return;
		showBlocksCommand.connectSourceEditingCommand(sourceEditingCommand);
		this.listenTo(sourceEditingCommand, 'change:value', () => showBlocksCommand.refresh());
	}

	override destroy(): void {
		this.controller.destroy();
		super.destroy();
	}
}
