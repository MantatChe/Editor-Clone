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
 * Toggles the `superscript` attribute on the current selection.
 *
 * Superscript is mutually exclusive with `subscript`: applying one removes the
 * other from the target range and pending selection attributes.
 */
export default class SuperscriptCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (collapsedSelectionIsInCode(selection)) {
					writer.removeSelectionAttribute('superscript');
					return;
				}

				if (this._getValue()) {
					writer.setSelectionAttribute('superscript', false);
				} else {
					writer.removeSelectionAttribute('subscript');
					writer.setSelectionAttribute('superscript', true);
				}
				return;
			}

			const targetRanges = getNonCodeTextRanges(selection);
			const shouldRemove = this._selectionHasSuperscriptOnAllText();
			for (const range of targetRanges) {
				if (shouldRemove) {
					writer.removeAttribute('superscript', range);
				} else {
					writer.removeAttribute('subscript', range);
					writer.setAttribute('superscript', true, range);
				}
			}

			const caret = selection.getLastPosition()!;
			writer.setSelection(caret);
			if (shouldRemove) {
				writer.removeSelectionAttribute('superscript');
			} else if (targetRanges.length > 0) {
				writer.removeSelectionAttribute('subscript');
				writer.setSelectionAttribute('superscript', true);
			}
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			if (collapsedSelectionIsInCode(selection)) return false;
			const explicit = selection.getAttribute('superscript');
			if (explicit !== undefined) return explicit === true;
			const position = selection.getFirstPosition();
			const text = textAtCollapsedPosition(position);
			return text?.getAttribute('superscript') === true;
		}
		return this._selectionHasSuperscriptOnAllText();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		if (selection.isCollapsed) {
			return editor.model.schema.checkAttribute('$text', 'superscript') && !collapsedSelectionIsInCode(selection);
		}

		return editor.model.schema.checkAttribute('$text', 'superscript') && selectionHasNonCodeText(selection);
	}

	private _selectionHasSuperscriptOnAllText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return selectionHasAttributeOnAllNonCodeText(editor.model.selection, 'superscript');
	}
}
