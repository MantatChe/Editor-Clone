// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import AiChatEditing from './aichatediting.js';
import type { AiChatSendOptions } from './types.js';

/** Sends a user message to the configured AI chat provider. */
export default class AiChatSendCommand extends Command {
	override execute(options: AiChatSendOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing;
		return editing.sendMessage(options);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || editor.editing.view.isComposing) return false;
		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing | undefined;
		return editing?.session.state !== 'streaming';
	}
}
