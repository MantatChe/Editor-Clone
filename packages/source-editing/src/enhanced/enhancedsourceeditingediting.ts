// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { assertSourceEditingConfigCompatible } from '../config.js';
import { ENHANCED_SOURCE_EDITING_COMMAND } from './constants.js';
import EnhancedSourceEditingCommand from './enhancedsourceeditingcommand.js';
import EnhancedSourceEditingController from './enhancedsourceeditingcontroller.js';

/** Registers enhanced source editing command and P8-S05 mutex guard. */
export default class EnhancedSourceEditingEditing extends Plugin {
	static override readonly pluginName = 'EnhancedSourceEditingEditing';

	readonly controller = new EnhancedSourceEditingController(this.editor);

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			sourceEditing: {
				enabled: false,
			},
			enhancedSourceEditing: {
				enabled: true,
			},
		});

		assertSourceEditingConfigCompatible(
			editor.config.get('sourceEditing'),
			editor.config.get('enhancedSourceEditing'),
		);

		editor.addCommand(ENHANCED_SOURCE_EDITING_COMMAND, new EnhancedSourceEditingCommand(this.controller));
		this.listenTo(editor, 'ready', () => {
			editor.commands.get(ENHANCED_SOURCE_EDITING_COMMAND)?.refresh();
		});
	}

	override destroy(): void {
		this.controller.destroy();
		super.destroy();
	}
}
