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
 * Toggles the `strikethrough` attribute on the current selection.
 *
 * Collapsed selections store the attribute on the selection for the next
 * insertion (pending attribute / typing inheritance).
 *
 * Inline code is exclusive: `strikethrough` never applies inside text carrying the
 * `code` attribute.
 *
 * Call via `editor.execute('strikethrough')` during editing; direct `command.execute()`
 * skips the composition guard on `CommandCollection.execute`.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export default class StrikethroughCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (collapsedSelectionIsInCode(selection)) {
					writer.removeSelectionAttribute('strikethrough');
					return;
				}

				if (this._getValue()) {
					// A collapsed caret inside an existing strikethrough text run may not
					// carry a pending selection attribute at all. Removing a
					// missing attribute would be a no-op and plain typing would
					// immediately inherit the surrounding run's strikethrough again, so use
					// an explicit false pending value as "type out of strikethrough".
					writer.setSelectionAttribute('strikethrough', false);
				} else {
					writer.setSelectionAttribute('strikethrough', true);
				}
				return;
			}

			// TODO(P1-S03): iterate schema.getValidRanges(selection, 'strikethrough') once engine ships the API.
			const targetRanges = getNonCodeTextRangesWithoutTrailingWhitespace(selection);
			const shouldRemove = this._selectionHasStrikethroughOnAllText();
			for (const range of targetRanges) {
				if (shouldRemove) {
					writer.removeAttribute('strikethrough', range);
				} else {
					writer.setAttribute('strikethrough', true, range);
				}
			}

			// Collapse so the next keystroke does not replace the formatted range.
			// Always collapse to the logical range end, not to the selection focus:
			// a right-to-left drag creates a backward selection whose focus is the
			// range start. Collapsing to that focus makes typing after pressing Strikethrough
			// jump to the beginning of the formatted text.
			const caret = selection.getLastPosition()!;
			writer.setSelection(caret);
			if (shouldRemove) {
				writer.removeSelectionAttribute('strikethrough');
			} else if (targetRanges.length > 0) {
				writer.setSelectionAttribute('strikethrough', true);
			}
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			if (collapsedSelectionIsInCode(selection)) return false;
			const explicit = selection.getAttribute('strikethrough');
			if (explicit !== undefined) {
				return explicit === true;
			}
			const position = selection.getFirstPosition();
			const text = textAtCollapsedPosition(position);
			return text?.getAttribute('strikethrough') === true;
		}
		return this._selectionHasStrikethroughOnAllText();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		if (selection.isCollapsed) {
			return (
				editor.model.schema.checkAttribute('$text', 'strikethrough') && !collapsedSelectionIsInCode(selection)
			);
		}

		return editor.model.schema.checkAttribute('$text', 'strikethrough') && selectionHasNonCodeText(selection);
	}

	/**
	 * True when every non-code text node in the selection carries `strikethrough`.
	 *
	 * @see https://w3c.github.io/editing/docs/editing.html — range formatting state
	 */
	private _selectionHasStrikethroughOnAllText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return selectionHasAttributeOnAllNonCodeTextWithoutTrailingWhitespace(editor.model.selection, 'strikethrough');
	}
}
