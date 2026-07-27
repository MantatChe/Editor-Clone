// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import AiReviewEditing from './aireviewediting.js';
import type { AiReviewResolveOptions } from './types.js';

/** Accepts one or all pending AI review issues. */
export default class AiReviewAcceptCommand extends Command {
	override execute(options: AiReviewResolveOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiReviewEditing') as AiReviewEditing;
		return editing.acceptReviewIssue(options);
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && !this.editor.editing.view.isComposing);
	}
}
