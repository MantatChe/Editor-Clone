// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { INSERT_DATE_TIME_COMMAND } from './constants.js';
import InsertDateTimeCommand from './insertdatetimecommand.js';

/** Registers locale-aware date/time insertion. */
export default class InsertDateTimeEditing extends Plugin {
	static override readonly pluginName = 'InsertDateTimeEditing';
	static override readonly requires = [ParagraphEditing, Typing];

	override init(): void {
		this.editor.config.define({
			insertDateTime: {
				enabled: true,
			},
		});
		this.editor.addCommand(INSERT_DATE_TIME_COMMAND, new InsertDateTimeCommand());
	}
}
