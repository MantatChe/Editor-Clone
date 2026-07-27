// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '@editor-clone/typing';

export interface SpecialCharactersCommandExecuteOptions {
	readonly character?: string;
}

/** Inserts a special character at the current selection. */
export default class SpecialCharactersCommand extends Command {
	override execute(options: SpecialCharactersCommandExecuteOptions = {}): void {
		const editor = this.editor;
		const character = options.character;
		if (!editor || !character) return;

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, character);
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		return editor.model.schema.checkChild(position.parent, '$text');
	}
}
