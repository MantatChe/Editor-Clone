// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type FindAndReplaceEditing from './findandreplaceediting.js';
import type { FindOptions } from './findutils.js';

export interface ReplaceAllCommandPayload extends FindOptions {
	readonly replacement: string;
}

/** Replaces every current find match in the document. */
export default class ReplaceAllCommand extends Command {
	override execute(payload: ReplaceAllCommandPayload = { query: '', replacement: '' }): void {
		const editor = this.editor;
		if (!editor) return;

		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		editing.replaceAll(payload);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		return editing.getState().matchCount > 0 || editing.canSearch();
	}
}
