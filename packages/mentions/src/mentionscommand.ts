// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';

/** Model attribute name for mention annotations. */
export const MENTION_ATTRIBUTE = 'mention';

export interface InsertMentionCommandOptions {
	/** The mention identifier (e.g. `'@Alice'`). */
	readonly mention: string;
	/** Optional range to replace (the trigger text `@Ali…`). */
	readonly range?: model.Range;
}

/**
 * Replaces the trigger text (`@query…`) with mention-attributed text.
 *
 * When no `range` is provided, uses the current model selection. The
 * inserted text carries the `mention` model attribute so it downcasts
 * to `<span class="mention" data-mention="@name">@name</span>`.
 */
export default class InsertMentionCommand extends Command {
	override execute(options: InsertMentionCommandOptions): void {
		const editor = this.editor;
		if (!editor) return;

		const mention = options.mention;

		editor.model.change(writer => {
			const range = options.range ?? editor.model.selection.getFirstRange();
			if (!range) return;

			// Delete the trigger text (@query...).
			writer.remove(range);

			// Insert the mention text with the mention attribute.
			const mentionText = writer.createText(mention, {
				[MENTION_ATTRIBUTE]: mention,
			});
			writer.insert(mentionText, range.start);

			// Place caret after the inserted mention.
			const endPos = model.Position.fromParentAndOffset(
				range.start.parent as model.Element,
				(range.start.offset) + mention.length,
			);
			writer.setSelection(endPos);
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return editor.model.schema.checkAttribute('$text', MENTION_ATTRIBUTE);
	}

	protected _getValue(): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const selection = editor.model.selection;
		const attr = selection.getAttribute(MENTION_ATTRIBUTE);
		return typeof attr === 'string' ? attr : null;
	}
}
