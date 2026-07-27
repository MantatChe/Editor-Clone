// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import AiTranslateEditing from './aitranslateediting.js';
import type { AiTranslateRunOptions } from './types.js';

/** Runs AI translation for the current selection or document. */
export default class AiTranslateRunCommand extends Command {
	override execute(options: AiTranslateRunOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiTranslateEditing') as AiTranslateEditing;
		return editing.runTranslate(options);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || editor.editing.view.isComposing) return false;
		const editing = editor.plugins.get('AiTranslateEditing') as AiTranslateEditing | undefined;
		return editing?.session.state !== 'running';
	}
}
