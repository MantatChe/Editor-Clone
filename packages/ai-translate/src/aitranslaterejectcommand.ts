// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import AiTranslateEditing from './aitranslateediting.js';
import type { AiTranslateResolveOptions } from './types.js';

/** Rejects one or all pending AI translation segments. */
export default class AiTranslateRejectCommand extends Command {
	override execute(options: AiTranslateResolveOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiTranslateEditing') as AiTranslateEditing;
		return editing.rejectTranslation(options);
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && !this.editor.editing.view.isComposing);
	}
}
