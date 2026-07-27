// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { readSpecialCharactersConfig } from './config.js';
import { SPECIAL_CHARACTERS_COMMAND } from './charactersets.js';
import SpecialCharactersCommand from './specialcharacterscommand.js';

/** Registers the special characters insert command. */
export default class SpecialCharactersEditing extends Plugin {
	static override readonly pluginName = 'SpecialCharactersEditing';
	static override readonly requires = [ParagraphEditing, Typing];

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			specialCharacters: {
				enabled: true,
			},
		});

		const config = readSpecialCharactersConfig(editor);
		if (!config.enabled) return;

		editor.addCommand(SPECIAL_CHARACTERS_COMMAND, new SpecialCharactersCommand());
	}
}
