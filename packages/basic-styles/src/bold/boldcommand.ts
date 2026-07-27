// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	collapsedSelectionHasAttribute,
	collapsedSelectionIsInCode,
	getNonCodeTextRanges,
	selectionHasAttributeOnAllNonCodeText,
	selectionHasNonCodeText,
} from '../code/attributecompat.js';

/**
 * Toggles the `bold` attribute on the current selection.
 *
 * Collapsed selections store the attribute on the selection for the next
 * insertion (pending attribute / typing inheritance).
 *
 * Inline code is exclusive: `bold` never applies inside text carrying the
 * `code` attribute.
 *
 * Call via `editor.execute('bold')` during editing; direct `command.execute()`
 * skips the composition guard on `CommandCollection.execute`.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export default class BoldCommand extends Command {
	private _lastAppliedRange: { range: model.Range; version: number } | null = null;

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (collapsedSelectionIsInCode(selection)) {
					writer.removeSelectionAttribute('bold');
					this._lastAppliedRange = null;
					return;
				}

				const repeatedRange = this._getRepeatedCollapsedToggleRange();
				if (repeatedRange) {
					writer.removeAttribute('bold', repeatedRange);
					writer.removeSelectionAttribute('bold');
					this._lastAppliedRange = null;
					return;
				}

				this._lastAppliedRange = null;
				if (this._getValue()) {
					// A collapsed caret inside an existing bold text run may not
					// carry a pending selection attribute at all. Removing a
					// missing attribute would be a no-op and plain typing would
					// immediately inherit the surrounding run's bold again, so use
					// an explicit false pending value as "type out of bold".
					const inheritedBold = collapsedSelectionHasAttributeIgnoringPending(selection, 'bold');
					if (selection.getAttribute('bold') === true && !inheritedBold) {
						writer.removeSelectionAttribute('bold');
					} else {
						writer.setSelectionAttribute('bold', false);
					}
				} else {
					writer.setSelectionAttribute('bold', true);
				}
				return;
			}

			// TODO(P0-S12): iterate schema.getValidRanges(selection, 'bold') once engine ships the API.
			const targetRanges = getNonCodeTextRanges(selection);
			const shouldRemove = this._selectionHasBoldOnAllText();
			this._lastAppliedRange = null;
			const shouldPreserveLinkSelection =
				targetRanges.length > 0 && selectionHasAttributeOnAllNonCodeText(selection, 'linkHref');
			const preservedRanges = shouldPreserveLinkSelection ? [...selection.getRanges()] : null;
			const wasBackward = selection.isBackward;
			for (const range of targetRanges) {
				if (shouldRemove) {
					writer.removeAttribute('bold', range);
				} else {
					writer.setAttribute('bold', true, range);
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
			// range start. Collapsing to that focus makes typing after pressing Bold
			// jump to the beginning of the formatted text.
			const caret = selection.getLastPosition()!;
			writer.setSelection(caret);
			if (shouldRemove) {
				writer.removeSelectionAttribute('bold');
			} else if (targetRanges.length > 0) {
				writer.setSelectionAttribute('bold', true);
			}
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			if (collapsedSelectionIsInCode(selection)) return false;
			return collapsedSelectionHasAttribute(selection, 'bold');
		}
		return this._selectionHasBoldOnAllText();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		if (selection.isCollapsed) {
			return editor.model.schema.checkAttribute('$text', 'bold') && !collapsedSelectionIsInCode(selection);
		}

		return editor.model.schema.checkAttribute('$text', 'bold') && selectionHasNonCodeText(selection);
	}

	/**
	 * True when every non-code text node in the selection carries `bold`.
	 *
	 * @see https://w3c.github.io/editing/docs/editing.html — range formatting state
	 */
	private _selectionHasBoldOnAllText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return selectionHasAttributeOnAllNonCodeText(editor.model.selection, 'bold');
	}

	private _getRepeatedCollapsedToggleRange(): model.Range | null {
		const editor = this.editor;
		const lastApplied = this._lastAppliedRange;
		if (!editor || !lastApplied) return null;
		if (lastApplied.version !== editor.model.version) return null;

		const selection = editor.model.selection;
		if (selection.getAttribute('bold') !== true) return null;
		const position = selection.getFirstPosition();
		if (!position || !position.isEqual(lastApplied.range.end)) return null;
		return lastApplied.range;
	}
}

function collapsedSelectionHasAttributeIgnoringPending(
	selection: model.Selection,
	attributeName: string,
): boolean {
	const position = selection.getFirstPosition();
	if (!position) return false;
	if (position.textNode instanceof model.Text) {
		return position.textNode.getAttribute(attributeName) === true;
	}
	return (
		(position.nodeBefore instanceof model.Text && position.nodeBefore.getAttribute(attributeName) === true) ||
		(position.nodeAfter instanceof model.Text && position.nodeAfter.getAttribute(attributeName) === true)
	);
}
