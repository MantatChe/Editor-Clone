// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import AiChatEditing from './aichatediting.js';
import type { AiChatInsertOptions } from './types.js';

/** Inserts an assistant chat response at the current editor selection. */
export default class AiChatInsertCommand extends Command {
	override execute(options: AiChatInsertOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing;
		return editing.insertResponse(options);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || editor.editing.view.isComposing) return false;
		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing | undefined;
		return Boolean(editing?.session.getLatestAssistantMessage());
	}
}
