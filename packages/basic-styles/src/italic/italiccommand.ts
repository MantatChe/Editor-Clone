// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	collapsedSelectionIsInCode,
	getNonCodeTextRanges,
	selectionHasAttributeOnAllNonCodeText,
	selectionHasNonCodeText,
	textAtCollapsedPosition,
} from '../code/attributecompat.js';

/**
 * Toggles the `italic` attribute on the current selection.
 *
 * Collapsed selections store the attribute on the selection for the next
 * insertion (pending attribute / typing inheritance).
 *
 * Inline code is exclusive: `italic` never applies inside text carrying the
 * `code` attribute.
 *
 * Call via `editor.execute('italic')` during editing; direct `command.execute()`
 * skips the composition guard on `CommandCollection.execute`.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export default class ItalicCommand extends Command {
	private _lastAppliedRange: { range: model.Range; version: number } | null = null;

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (collapsedSelectionIsInCode(selection)) {
					writer.removeSelectionAttribute('italic');
					this._lastAppliedRange = null;
					return;
				}

				const repeatedRange = this._getRepeatedCollapsedToggleRange();
				if (repeatedRange) {
					writer.removeAttribute('italic', repeatedRange);
					writer.removeSelectionAttribute('italic');
					this._lastAppliedRange = null;
					return;
				}

				this._lastAppliedRange = null;
				if (this._getValue()) {
					// A collapsed caret inside an existing italic text run may not
					// carry a pending selection attribute at all. Removing a
					// missing attribute would be a no-op and plain typing would
					// immediately inherit the surrounding run's italic again, so use
					// an explicit false pending value as "type out of italic".
					writer.setSelectionAttribute('italic', false);
				} else {
					writer.setSelectionAttribute('italic', true);
				}
				return;
			}

			// TODO(P1-S01): iterate schema.getValidRanges(selection, 'italic') once engine ships the API.
			const targetRanges = getNonCodeTextRanges(selection);
			const shouldRemove = this._selectionHasItalicOnAllText();
			this._lastAppliedRange = null;
			const shouldPreserveLinkSelection =
				targetRanges.length > 0 && selectionHasAttributeOnAllNonCodeText(selection, 'linkHref');
			const preservedRanges = shouldPreserveLinkSelection ? [...selection.getRanges()] : null;
			const wasBackward = selection.isBackward;
			for (const range of targetRanges) {
				if (shouldRemove) {
					writer.removeAttribute('italic', range);
				} else {
					writer.setAttribute('italic', true, range);
				}
			}

			if (!shouldRemove && targetRanges.length > 0) {
				const first = targetRanges[0]!;
				const last = targetRanges[targetRanges.length - 1]!;
				this._lastAppliedRange = {
					range: new model.Range(first.start, last.end),
					version: editor.model.version,
				};
			}

			if (preservedRanges) {
				writer.setSelection(preservedRanges, { backward: wasBackward });
				return;
			}

			// Collapse so the next keystroke does not replace the formatted range.
			// Always collapse to the logical range end, not to the selection focus:
			// a right-to-left drag creates a backward selection whose focus is the
			// range start. Collapsing to that focus makes typing after pressing Italic
			// jump to the beginning of the formatted text.
			const caret = selection.getLastPosition()!;
			writer.setSelection(caret);
			if (shouldRemove) {
				writer.removeSelectionAttribute('italic');
			} else if (targetRanges.length > 0) {
				writer.setSelectionAttribute('italic', true);
			}
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			if (collapsedSelectionIsInCode(selection)) return false;
			const explicit = selection.getAttribute('italic');
			if (explicit !== undefined) {
				return explicit === true;
			}
			const position = selection.getFirstPosition();
			const text = textAtCollapsedPosition(position);
			return text?.getAttribute('italic') === true;
		}
		return this._selectionHasItalicOnAllText();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		if (selection.isCollapsed) {
			return editor.model.schema.checkAttribute('$text', 'italic') && !collapsedSelectionIsInCode(selection);
		}

		return editor.model.schema.checkAttribute('$text', 'italic') && selectionHasNonCodeText(selection);
	}

	/**
	 * True when every non-code text node in the selection carries `italic`.
	 *
	 * @see https://w3c.github.io/editing/docs/editing.html — range formatting state
	 */
	private _selectionHasItalicOnAllText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return selectionHasAttributeOnAllNonCodeText(editor.model.selection, 'italic');
	}

	private _getRepeatedCollapsedToggleRange(): model.Range | null {
		const editor = this.editor;
		const lastApplied = this._lastAppliedRange;
		if (!editor || !lastApplied) return null;
		if (lastApplied.version !== editor.model.version) return null;

		const selection = editor.model.selection;
		if (selection.getAttribute('italic') !== true) return null;
		const position = selection.getFirstPosition();
		if (!position || !position.isEqual(lastApplied.range.end)) return null;
		return lastApplied.range;
	}
}
