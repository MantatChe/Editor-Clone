// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { insertTextAtSelection } from './insertutils.js';

export interface InputCommandOptions {
	readonly text?: string;
}

/** Inserts replacement text while inheriting formatting from the original selection. */
export default class InputCommand extends Command {
	override execute(options: InputCommandOptions = {}): boolean {
		const editor = this.editor;
		const text = typeof options.text === 'string' ? options.text : '';
		if (!editor || !text) return false;

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, text);
		});
		return true;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;

		const selection = editor.model.selection;
		const parent = selection.getFirstPosition()?.parent;
		if (parent && editor.model.schema.checkChild(parent, '$text')) return true;

		// A root-level, non-collapsed selection is valid input even though `$text`
		// cannot be inserted directly into the root. `insertTextAtSelection()`
		// removes the selected blocks/objects first and creates a paragraph for the
		// replacement text. Without this branch, select-all followed by typing is
		// silently ignored whenever the selection spans a table or another block
		// object (reference-editor#17294).
		return !selection.isCollapsed && Boolean(editor.model.getRoot('main'));
	}
}
