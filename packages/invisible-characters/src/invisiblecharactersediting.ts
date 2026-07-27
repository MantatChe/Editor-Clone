// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { INVISIBLE_CHARACTERS_COMMAND } from './constants.js';
import InvisibleCharactersCommand from './invisiblecharacterscommand.js';
import InvisibleCharactersController from './invisiblecharacterscontroller.js';
import { installInvisibleCharactersStyles } from './invisiblecharactersstyles.js';

/** Registers the invisible-characters command, stylesheet, and overlay lifecycle. */
export default class InvisibleCharactersEditing extends Plugin {
	static override readonly pluginName = 'InvisibleCharactersEditing';

	readonly controller = new InvisibleCharactersController(this.editor);

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			invisibleCharacters: {
				enabled: true,
			},
		});

		installInvisibleCharactersStyles();
		editor.addCommand(INVISIBLE_CHARACTERS_COMMAND, new InvisibleCharactersCommand(this.controller));
		this.listenTo(editor.model, 'change:data', () => this.controller.scheduleRefresh());
	}

	override destroy(): void {
		this.controller.destroy();
		super.destroy();
	}
}
