// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import {
	collapsedSelectionIsInCode,
	getNonCodeTextRanges,
	selectionHasAttributeOnAllNonCodeText,
	selectionHasNonCodeText,
	textAtCollapsedPosition,
} from '../code/attributecompat.js';

/**
 * Toggles the `subscript` attribute on the current selection.
 *
 * Subscript is mutually exclusive with `superscript`: applying one removes the
 * other from the target range and pending selection attributes.
 */
export default class SubscriptCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (collapsedSelectionIsInCode(selection)) {
					writer.removeSelectionAttribute('subscript');
					return;
				}

				if (this._getValue()) {
					writer.setSelectionAttribute('subscript', false);
				} else {
					writer.removeSelectionAttribute('superscript');
					writer.setSelectionAttribute('subscript', true);
				}
				return;
			}

			const targetRanges = getNonCodeTextRanges(selection);
			const shouldRemove = this._selectionHasSubscriptOnAllText();
			for (const range of targetRanges) {
				if (shouldRemove) {
					writer.removeAttribute('subscript', range);
				} else {
					writer.removeAttribute('superscript', range);
					writer.setAttribute('subscript', true, range);
				}
			}

			const caret = selection.getLastPosition()!;
			writer.setSelection(caret);
			if (shouldRemove) {
				writer.removeSelectionAttribute('subscript');
			} else if (targetRanges.length > 0) {
				writer.removeSelectionAttribute('superscript');
				writer.setSelectionAttribute('subscript', true);
			}
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			if (collapsedSelectionIsInCode(selection)) return false;
			const explicit = selection.getAttribute('subscript');
			if (explicit !== undefined) return explicit === true;
			const position = selection.getFirstPosition();
			const text = textAtCollapsedPosition(position);
			return text?.getAttribute('subscript') === true;
		}
		return this._selectionHasSubscriptOnAllText();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		if (selection.isCollapsed) {
			return editor.model.schema.checkAttribute('$text', 'subscript') && !collapsedSelectionIsInCode(selection);
		}

		return editor.model.schema.checkAttribute('$text', 'subscript') && selectionHasNonCodeText(selection);
	}

	private _selectionHasSubscriptOnAllText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return selectionHasAttributeOnAllNonCodeText(editor.model.selection, 'subscript');
	}
}
