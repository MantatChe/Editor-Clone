// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	CODE_EXCLUSIVE_ATTRIBUTES,
	collapsedSelectionIsInCode,
	getTextRanges,
	removeExclusiveCodeAttributesFromSelection,
	textAtCollapsedPosition,
} from './attributecompat.js';

/**
 * Toggles inline `code` on the current selection.
 *
 * Code is exclusive with visual inline formatting. Applying code removes bold,
 * italic, underline, and strikethrough from the target text and clears those
 * pending selection attributes.
 */
export default class CodeCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (this._getValue()) {
					writer.setSelectionAttribute('code', false);
				} else {
					removeExclusiveCodeAttributesFromSelection(writer);
					writer.setSelectionAttribute('code', true);
				}
				return;
			}

			const shouldRemove = this._selectionHasCodeOnAllText();
			for (const range of selection.getRanges()) {
				for (const entry of getTextRanges(range)) {
					if (shouldRemove) {
						writer.removeAttribute('code', entry.range);
						continue;
					}
					for (const key of CODE_EXCLUSIVE_ATTRIBUTES) {
						writer.removeAttribute(key, entry.range);
					}
					writer.setAttribute('code', true, entry.range);
				}
			}

			const caret = selection.getLastPosition()!;
			writer.setSelection(caret);
			if (shouldRemove) {
				writer.removeSelectionAttribute('code');
			} else {
				removeExclusiveCodeAttributesFromSelection(writer);
				writer.setSelectionAttribute('code', true);
			}
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			const explicit = selection.getAttribute('code');
			if (explicit !== undefined) return explicit === true;
			return collapsedSelectionIsInCode(selection);
		}
		return this._selectionHasCodeOnAllText();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			return editor.model.schema.checkAttribute('$text', 'code');
		}
		return editor.model.schema.checkAttribute('$text', 'code') && this._selectionTouchesText();
	}

	private _selectionTouchesText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			return textAtCollapsedPosition(selection.getFirstPosition()) instanceof model.Text;
		}
		for (const range of selection.getRanges()) {
			if (getTextRanges(range).length > 0) return true;
		}
		return false;
	}

	private _selectionHasCodeOnAllText(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		let sawText = false;
		for (const range of selection.getRanges()) {
			for (const entry of getTextRanges(range)) {
				sawText = true;
				if (entry.text.getAttribute('code') !== true) return false;
			}
		}
		return sawText;
	}
}
