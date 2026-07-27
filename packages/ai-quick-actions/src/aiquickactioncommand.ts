// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { AiQuickActionExecuteOptions } from './types.js';
import AiQuickActionsEditing from './aiquickactionsediting.js';

/** Runs a configured AI quick action against the current non-collapsed selection. */
export default class AiQuickActionCommand extends Command {
	override execute(options: AiQuickActionExecuteOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiQuickActionsEditing') as AiQuickActionsEditing;
		return editing.runAction(options);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || editor.editing.view.isComposing) return false;
		return !editor.model.selection.isCollapsed;
	}
}
