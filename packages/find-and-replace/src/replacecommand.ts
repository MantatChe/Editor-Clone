// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type FindAndReplaceEditing from './findandreplaceediting.js';
import type { FindOptions } from './findutils.js';

export interface ReplaceCommandPayload extends FindOptions {
	readonly replacement: string;
}

/** Replaces the active find match once. */
export default class ReplaceCommand extends Command {
	override execute(payload: ReplaceCommandPayload = { query: '', replacement: '' }): void {
		const editor = this.editor;
		if (!editor) return;

		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		editing.replaceActive(payload);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		return editing.hasActiveMatch() || editing.canSearch();
	}
}
