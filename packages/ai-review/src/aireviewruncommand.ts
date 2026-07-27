// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import AiReviewEditing from './aireviewediting.js';
import type { AiReviewRunOptions } from './types.js';

/** Runs an AI review scan for the current editor document. */
export default class AiReviewRunCommand extends Command {
	override execute(options: AiReviewRunOptions = {}) {
		const editor = this.editor;
		if (!editor) return null;
		const editing = editor.plugins.get('AiReviewEditing') as AiReviewEditing;
		return editing.runReview(options);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || editor.editing.view.isComposing) return false;
		const editing = editor.plugins.get('AiReviewEditing') as AiReviewEditing | undefined;
		return editing?.session.state !== 'running';
	}
}
