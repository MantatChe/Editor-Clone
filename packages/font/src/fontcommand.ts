// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	FONT_COLOR,
	clearEmptyBlockDataFontAttribute,
	collapsedSelectionIsInCode,
	commonAttributeValueOnNonCodeText,
	getTextRanges,
	getNonCodeTextRanges,
	selectionHasNonCodeText,
	textAtCollapsedPosition,
	type FontAttributeKey,
	type FontNormalizer,
} from './fontutils.js';

export interface FontCommandExecuteOptions {
	readonly value?: unknown;
}

/**
 * Applies or removes a string-valued inline font attribute on non-code text.
 */
export default class FontCommand extends Command {
	private readonly _attributeKey: FontAttributeKey;
	private readonly _normalize: FontNormalizer;
	private _lastAppliedRange: { range: model.Range; version: number; value: string } | null = null;

	constructor(attributeKey: FontAttributeKey, normalize: FontNormalizer) {
		super();
		this._attributeKey = attributeKey;
		this._normalize = normalize;
	}

	override execute(options: FontCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		const next = this._normalize(options.value);
		const removing = next === null;

		editor.model.change(writer => {
			const selection = editor.model.selection;

			if (selection.isCollapsed) {
				const repeatedRange = this._getRepeatedCollapsedRange();
				if (repeatedRange) {
					if (removing) writer.removeAttribute(this._attributeKey, repeatedRange);
					else writer.setAttribute(this._attributeKey, next, repeatedRange);
					this._lastAppliedRange = next === null
						? null
						: { range: repeatedRange, version: editor.model.version, value: next };
					if (removing) writer.removeSelectionAttribute(this._attributeKey);
					else writer.setSelectionAttribute(this._attributeKey, next);
					return;
				}

				this._lastAppliedRange = null;
				const emptyBlock = this._emptyBlockAtSelection(selection);
				if (emptyBlock) clearEmptyBlockDataFontAttribute(writer, emptyBlock, this._attributeKey);
				if (collapsedSelectionIsInCode(selection) && !this._allowsCodeText()) {
					writer.removeSelectionAttribute(this._attributeKey);
					if (emptyBlock) writer.removeAttribute(this._attributeKey, emptyBlock);
					return;
				}

				if (removing) {
					if (this._getValue() !== null) writer.setSelectionAttribute(this._attributeKey, false);
					else writer.removeSelectionAttribute(this._attributeKey);
					if (emptyBlock) writer.removeAttribute(this._attributeKey, emptyBlock);
				} else {
					writer.setSelectionAttribute(this._attributeKey, next);
					if (emptyBlock) writer.setAttribute(this._attributeKey, next, emptyBlock);
				}
				return;
			}

			const targetRanges = this._allowsCodeText()
				? [...selection.getRanges()].flatMap(range => getTextRanges(range).map(entry => entry.range))
				: getNonCodeTextRanges(selection);
			for (const range of targetRanges) {
				if (removing) writer.removeAttribute(this._attributeKey, range);
				else writer.setAttribute(this._attributeKey, next, range);
			}
			const emptyBlocks = getSelectedEmptyFormattingBlocks(editor.model, selection, this._attributeKey);
			for (const block of emptyBlocks) {
				clearEmptyBlockDataFontAttribute(writer, block, this._attributeKey);
				if (removing) writer.removeAttribute(this._attributeKey, block);
				else writer.setAttribute(this._attributeKey, next, block);
			}
			if (targetRanges.length > 0 && next !== null) {
				const first = targetRanges[0]!;
				const last = targetRanges[targetRanges.length - 1]!;
				this._lastAppliedRange = {
					range: new model.Range(first.start, last.end),
					version: editor.model.version,
					value: next,
				};
			} else {
				this._lastAppliedRange = null;
			}

			const caret = selection.getLastPosition();
			if (caret) writer.setSelection(caret);
			if (removing) writer.removeSelectionAttribute(this._attributeKey);
			else if (targetRanges.length > 0 || emptyBlocks.length > 0) writer.setSelectionAttribute(this._attributeKey, next);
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
			if (typeof inherited === 'string') return inherited;
			const emptyBlock = this._emptyBlockAtSelection(selection);
			const blockValue = emptyBlock?.getAttribute(this._attributeKey);
			return typeof blockValue === 'string' ? blockValue : null;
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

	private _emptyBlockAtSelection(selection: model.Selection): model.Element | null {
		const editor = this.editor;
		if (!editor) return null;
		const position = selection.getFirstPosition();
		const parent = position?.parent;
		if (!(parent instanceof model.Element)) return null;
		if (!editor.model.schema.isBlock(parent) || parent.maxOffset !== 0) return null;
		if (!editor.model.schema.checkAttribute(parent, this._attributeKey)) return null;
		return parent;
	}

	private _getRepeatedCollapsedRange(): model.Range | null {
		const editor = this.editor;
		const lastApplied = this._lastAppliedRange;
		if (!editor || !lastApplied || lastApplied.version !== editor.model.version) return null;

		const selection = editor.model.selection;
		if (selection.getAttribute(this._attributeKey) !== lastApplied.value) return null;

		const position = selection.getFirstPosition();
		if (!position || !position.isEqual(lastApplied.range.end)) return null;
		return lastApplied.range;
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

function getSelectedEmptyFormattingBlocks(
	document: model.Document,
	selection: model.Selection,
	attributeKey: string,
): model.Element[] {
	const root = document.getRoot('main');
	if (!root) return [];
	const out: model.Element[] = [];
	collectSelectedEmptyFormattingBlocks(root, document, selection, attributeKey, out);
	return out;
}

function collectSelectedEmptyFormattingBlocks(
	parent: model.Element | model.DocumentFragment,
	document: model.Document,
	selection: model.Selection,
	attributeKey: string,
	out: model.Element[],
): void {
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (selectionContainsElement(selection, child) && isEmptyFormattingBlock(document, child, attributeKey)) {
			out.push(child);
			continue;
		}
		collectSelectedEmptyFormattingBlocks(child, document, selection, attributeKey, out);
	}
}

function selectionContainsElement(selection: model.Selection, element: model.Element): boolean {
	let elementRange: model.Range;
	try {
		elementRange = model.Range.createOn(element);
	} catch {
		return false;
	}
	for (const range of selection.getRanges()) {
		if (range.containsRange(elementRange, true)) return true;
	}
	return false;
}

function isEmptyFormattingBlock(document: model.Document, element: model.Element, attributeKey: string): boolean {
	return (
		document.schema.isBlock(element) &&
		element.maxOffset === 0 &&
		document.schema.checkAttribute(element, attributeKey)
	);
}
