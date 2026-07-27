// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { LINK_HREF, LINK_HTML_ATTRIBUTES, LINK_TARGET } from './constants.js';
import type { LinkDecoratorSet } from './decorators/linkdecoratorconfig.js';
import { getNonCodeTextRanges, getTextRangeEntries, textAtCollapsedPosition } from './linkutils.js';

/** Removes link attributes while leaving the text content intact. */
export default class UnlinkCommand extends Command {
	private readonly _decorators: LinkDecoratorSet;

	constructor(decorators: LinkDecoratorSet) {
		super();
		this._decorators = decorators;
	}

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const selection = editor.model.selection;
			const selectedElement = this._selectedLinkableElement();
			if (selectedElement) {
				writer.removeAttribute(LINK_HREF, selectedElement);
				writer.removeAttribute(LINK_HTML_ATTRIBUTES, selectedElement);
				writer.removeAttribute(LINK_TARGET, selectedElement);
				for (const decorator of this._decorators.manual) {
					writer.removeAttribute(decorator.modelAttribute, selectedElement);
				}
				writer.removeSelectionAttribute(LINK_HREF);
				writer.removeSelectionAttribute(LINK_HTML_ATTRIBUTES);
				writer.removeSelectionAttribute(LINK_TARGET);
				for (const decorator of this._decorators.manual)
					writer.removeSelectionAttribute(decorator.modelAttribute);
				return;
			}

			if (selection.isCollapsed) {
				const text = textAtCollapsedPosition(selection.getFirstPosition());
				if (text?.hasAttribute(LINK_HREF)) {
					const linkRange = getContiguousLinkRange(text);
					writer.removeAttribute(LINK_HREF, linkRange);
					writer.removeAttribute(LINK_HTML_ATTRIBUTES, linkRange);
					writer.removeAttribute(LINK_TARGET, linkRange);
					for (const decorator of this._decorators.manual) {
						writer.removeAttribute(decorator.modelAttribute, linkRange);
					}
				}
				writer.removeSelectionAttribute(LINK_HREF);
				writer.removeSelectionAttribute(LINK_HTML_ATTRIBUTES);
				writer.removeSelectionAttribute(LINK_TARGET);
				for (const decorator of this._decorators.manual)
					writer.removeSelectionAttribute(decorator.modelAttribute);
				return;
			}
			const ranges = getSelectedLinkRanges(selection);
			for (const range of ranges.length > 0 ? ranges : getNonCodeTextRanges(selection)) {
				writer.removeAttribute(LINK_HREF, range);
				writer.removeAttribute(LINK_HTML_ATTRIBUTES, range);
				writer.removeAttribute(LINK_TARGET, range);
				for (const decorator of this._decorators.manual)
					writer.removeAttribute(decorator.modelAttribute, range);
			}
			const caret = selection.getLastPosition();
			if (caret) writer.setSelection(caret);
			writer.removeSelectionAttribute(LINK_HREF);
			writer.removeSelectionAttribute(LINK_HTML_ATTRIBUTES);
			writer.removeSelectionAttribute(LINK_TARGET);
			for (const decorator of this._decorators.manual) writer.removeSelectionAttribute(decorator.modelAttribute);
		});
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		const selectedElement = this._selectedLinkableElement();
		if (selectedElement) return selectedElement.hasAttribute(LINK_HREF);
		if (selection.isCollapsed)
			return textAtCollapsedPosition(selection.getFirstPosition())?.hasAttribute(LINK_HREF) === true;
		for (const range of selection.getRanges()) {
			for (const step of range.getWalker()) {
				if (step.type === 'text' && step.item.textNode.hasAttribute(LINK_HREF)) return true;
			}
		}
		return false;
	}

	protected _checkEnabled(): boolean {
		return this._getValue();
	}

	private _selectedLinkableElement(): model.Element | null {
		const editor = this.editor;
		if (!editor) return null;
		const selected = editor.model.selection.getSelectedElement();
		if (!(selected instanceof model.Element)) return null;
		if (editor.model.schema.checkAttribute(selected, LINK_HREF) || selected.hasAttribute(LINK_HREF)) return selected;
		return null;
	}
}

function getSelectedLinkRanges(selection: model.Selection): model.Range[] {
	const ranges: model.Range[] = [];
	for (const range of getNonCodeTextRanges(selection)) {
		for (const entry of getTextRangeEntries(range)) {
			if (!entry.text.hasAttribute(LINK_HREF)) continue;
			const linkRange = getContiguousLinkRange(entry.text);
			if (!ranges.some(existing => existing.isEqual(linkRange))) ranges.push(linkRange);
		}
	}
	return ranges;
}

function getContiguousLinkRange(text: model.Text): model.Range {
	const parent = text.parent;
	const index = text.index;
	const href = text.getAttribute(LINK_HREF);
	if (!parent || index === null || href === undefined) return model.Range.createOn(text);

	let first = text;
	for (let i = index - 1; i >= 0; i--) {
		const child = parent.getChild(i);
		if (!(child instanceof model.Text) || child.getAttribute(LINK_HREF) !== href) break;
		first = child;
	}

	let last = text;
	for (let i = index + 1; i < parent.childCount; i++) {
		const child = parent.getChild(i);
		if (!(child instanceof model.Text) || child.getAttribute(LINK_HREF) !== href) break;
		last = child;
	}

	const startOffset = first.startOffset;
	const endOffset = last.endOffset;
	if (startOffset === null || endOffset === null) return model.Range.createOn(text);

	return new model.Range(
		model.Position.fromParentAndOffset(parent, startOffset),
		model.Position.fromParentAndOffset(parent, endOffset),
	);
}
