// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import AiChatEditing from '../aichatediting.js';
import type { AiChatShortcutSendOptions } from '../types.js';

/** Executes a configured AI chat shortcut as a templated chat prompt. */
export default class AiChatShortcutCommand extends Command {
	override execute(options: AiChatShortcutSendOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing;
		return editing.sendShortcut(options);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || editor.editing.view.isComposing) return false;
		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing | undefined;
		return Boolean(editing?.shortcuts.length) && editing?.session.state !== 'streaming';
	}
}
