// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { model } from '@editor-clone/engine';
import {
	FONT_COLOR,
	collapsedSelectionIsInCode,
	commonAttributeValueOnNonCodeText,
	getTextRanges,
	getNonCodeTextRanges,
	selectionHasNonCodeText,
	textAtCollapsedPosition,
	type StringAttributeNormalizer,
} from './colorutils.js';

export interface ColorCommandExecuteOptions {
	readonly value?: unknown;
}

/** Applies/removes a sanitized string-valued inline color-like attribute. */
export default class ColorCommand extends Command {
	private readonly _attributeKey: string;
	private readonly _normalize: StringAttributeNormalizer;

	constructor(attributeKey: string, normalize: StringAttributeNormalizer) {
		super();
		this._attributeKey = attributeKey;
		this._normalize = normalize;
	}

	override execute(options: ColorCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		const next = this._normalize(options.value);
		const removing = next === null;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				if (collapsedSelectionIsInCode(selection) && !this._allowsCodeText()) {
					writer.removeSelectionAttribute(this._attributeKey);
					return;
				}

				if (removing) {
					if (this._getValue() !== null) writer.setSelectionAttribute(this._attributeKey, false);
					else writer.removeSelectionAttribute(this._attributeKey);
				} else {
					writer.setSelectionAttribute(this._attributeKey, next);
				}
				return;
			}

			const originalRanges = [...selection.getRanges()];
			const originalDirection = selection.isBackward;
			const targetRanges = this._allowsCodeText()
				? [...selection.getRanges()].flatMap(range => getTextRanges(range).map(entry => entry.range))
				: getNonCodeTextRanges(selection);
			for (const range of targetRanges) {
				if (removing) writer.removeAttribute(this._attributeKey, range);
				else writer.setAttribute(this._attributeKey, next, range);
			}

			// Keep the user's selection active so a foreground choice can be
			// followed immediately by a background choice (and vice versa).
			// Collapsing to the caret here silently applied the second picker to
			// future typing instead of the text the user had selected.
			writer.setSelection(originalRanges, { backward: originalDirection });
			if (removing) writer.removeSelectionAttribute(this._attributeKey);
			else if (targetRanges.length > 0) writer.setSelectionAttribute(this._attributeKey, next);
		});
	}

	protected _getValue(): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			if (collapsedSelectionIsInCode(selection) && !this._allowsCodeText()) return null;
			const explicit = selection.getAttribute(this._attributeKey);
			if (explicit !== undefined) return typeof explicit === 'string' ? explicit : null;
			const text = textAtCollapsedPosition(selection.getFirstPosition());
			const inherited = text?.getAttribute(this._attributeKey);
			return typeof inherited === 'string' ? inherited : null;
		}
		return this._allowsCodeText()
			? commonAttributeValueOnAllText(selection, this._attributeKey)
			: commonAttributeValueOnNonCodeText(selection, this._attributeKey);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (selection.isCollapsed) {
			return (
				editor.model.schema.checkAttribute('$text', this._attributeKey) &&
				(this._allowsCodeText() || !collapsedSelectionIsInCode(selection))
			);
		}
		return (
			editor.model.schema.checkAttribute('$text', this._attributeKey) &&
			(this._allowsCodeText() ? selectionHasAnyText(selection) : selectionHasNonCodeText(selection))
		);
	}

	private _allowsCodeText(): boolean {
		return this._attributeKey === FONT_COLOR;
	}
}

function selectionHasAnyText(selection: model.Selection): boolean {
	for (const range of selection.getRanges()) {
		if (getTextRanges(range).length > 0) return true;
	}
	return false;
}

function commonAttributeValueOnAllText(selection: model.Selection, attributeName: string): string | null {
	let sawText = false;
	let common: string | null = null;
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			sawText = true;
			const raw = entry.text.getAttribute(attributeName);
			const value = typeof raw === 'string' ? raw : null;
			if (common === null) {
				common = value;
				continue;
			}
			if (common !== value) return null;
		}
	}
	return sawText ? common : null;
}
