// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import {
	collapsedSelectionIsInCode,
	getNonCodeTextRangesWithoutTrailingWhitespace,
	selectionHasAttributeOnAllNonCodeTextWithoutTrailingWhitespace,
	selectionHasNonCodeText,
	textAtCollapsedPosition,
} from '../code/attributecompat.js';

/**
 * Toggles the `underline` attribute on the current selection.
 *
 * Collapsed selections store the attribute on the selection for the next
 * insertion (pending attribute / typing inheritance).
 *
 * Inline code is exclusive: `underline` never applies inside text carrying the
 * `code` attribute.
 *
 * Call via `editor.execute('underline')` during editing; direct `command.execute()`
 * skips the composition guard on `CommandCollection.execute`.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export default class UnderlineCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (collapsedSelectionIsInCode(selection)) {
					writer.removeSelectionAttribute('underline');
					return;
				}

				if (this._getValue()) {
					// A collapsed caret inside an existing underline text run may not
					// carry a pending selection attribute at all. Removing a
					// missing attribute would be a no-op and plain typing would
					// immediately inherit the surrounding run's underline again, so use
					// an explicit false pending value as "type out of underline".
					writer.setSelectionAttribute('underline', false);
				} else {
					writer.setSelectionAttribute('underline', true);
				}
				return;
			}

			// TODO(P1-S02): iterate schema.getValidRanges(selection, 'underline') once engine ships the API.
			const targetRanges = getNonCodeTextRangesWithoutTrailingWhitespace(selection);
			const shouldRemove = this._selectionHasUnderlineOnAllText();
			for (const range of targetRanges) {
				if (shouldRemove) {
					writer.removeAttribute('underline', range);
				} else {
					writer.setAttribute('underline', true, range);
				}
			}

			// Collapse so the next keystroke does not replace the formatted range.
			// Always collapse to the logical range end, not to the selection focus:
			// a right-to-left drag creates a backward selection whose focus is the
			// range start. Collapsing to that focus makes typing after pressing Underline
			// jump to the beginning of the formatted text.
			const caret = selection.getLastPosition()!;
			writer.setSelection(caret);
			if (shouldRemove) {
				writer.removeSelectionAttribute('underline');
			} else if (targetRanges.length > 0) {
				writer.setSelectionAttribute('underline', true);
			}
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			if (collapsedSelectionIsInCode(selection)) return false;
			const explicit = selection.getAttribute('underline');
			if (explicit !== undefined) {
				return explicit === true;
			}
			const position = selection.getFirstPosition();
			const text = textAtCollapsedPosition(position);
			return text?.getAttribute('underline') === true;
		}
		return this._selectionHasUnderlineOnAllText();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		if (selection.isCollapsed) {
			return editor.model.schema.checkAttribute('$text', 'underline') && !collapsedSelectionIsInCode(selection);
		}

		return editor.model.schema.checkAttribute('$text', 'underline') && selectionHasNonCodeText(selection);
	}

	/**
	 * True when every non-code text node in the selection carries `underline`.
	 *
	 * @see https://w3c.github.io/editing/docs/editing.html — range formatting state
	 */
	private _selectionHasUnderlineOnAllText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return selectionHasAttributeOnAllNonCodeTextWithoutTrailingWhitespace(editor.model.selection, 'underline');
	}
}
