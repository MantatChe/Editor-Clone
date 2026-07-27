// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { LINK_HREF, LINK_HTML_ATTRIBUTES } from './constants.js';
import {
	computeLinkRuntimeAttributes,
	readLinkDecorators,
	selectedManualDecoratorsFromAttributes,
	type LinkDecoratorSet,
} from './decorators/linkdecoratorconfig.js';
import {
	commonLinkHref,
	getNonCodeTextRangesWithoutBoundaryWhitespace,
	getTextRangeEntries,
	isCollapsedSelectionInCode,
	isCodeText,
	normalizeLinkHref,
	toRelativeLinkHref,
	selectionHasNonCodeText,
	textAtCollapsedPosition,
} from './linkutils.js';

export interface LinkCommandExecuteOptions {
	readonly href?: string | null;
	readonly decorators?: Record<string, boolean>;
}

export interface LinkCommandValue {
	readonly href: string | null;
	readonly decorators: Record<string, boolean>;
}

/** Applies or updates the `linkHref` text attribute on the current selection. */
export default class LinkCommand extends Command {
	private readonly _decorators: LinkDecoratorSet;
	private readonly _allowedProtocols: readonly string[];
	private readonly _relativeUrls: boolean;
	private readonly _documentBaseUrl: string | null;

	constructor(
		decorators: LinkDecoratorSet,
		allowedProtocols: readonly string[] = [],
		options: { readonly relativeUrls?: boolean; readonly documentBaseUrl?: string } = {},
	) {
		super();
		this._decorators = decorators;
		this._allowedProtocols = allowedProtocols;
		this._relativeUrls = options.relativeUrls === true;
		this._documentBaseUrl = typeof options.documentBaseUrl === 'string' ? options.documentBaseUrl : null;
	}

	override execute(options: LinkCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		let normalizedHref = normalizeLinkHref(options.href ?? this._currentHref(), {
			allowedProtocols: this._allowedProtocols,
		});
		if (normalizedHref && this._relativeUrls && this._documentBaseUrl) {
			normalizedHref = toRelativeLinkHref(normalizedHref, this._documentBaseUrl);
		}
		const clear = normalizedHref === null;
		const manual = options.decorators ?? this._currentManualDecoratorState();

		editor.model.change(writer => {
			const selection = editor.model.selection;
			if (selectionIsInsideCodeBlock(selection)) return;
			const manualAttrs = this._manualAttributeValues(manual);
			const selectedElement = this._selectedLinkableElement();

			if (selectedElement) {
				if (clear) {
					this._removeLinkAttributesFromElement(writer, selectedElement);
				} else {
					writer.setAttribute(LINK_HREF, normalizedHref, selectedElement);
					for (const [key, value] of Object.entries(manualAttrs)) {
						if (value === true) writer.setAttribute(key, true, selectedElement);
						else writer.removeAttribute(key, selectedElement);
					}
				}
				if (clear) this._clearSelectionAttributes(writer);
				else {
					writer.setSelectionAttribute(LINK_HREF, normalizedHref);
					for (const [key, value] of Object.entries(manualAttrs)) {
						if (value === true) writer.setSelectionAttribute(key, true);
						else writer.removeSelectionAttribute(key);
					}
				}
				return;
			}

			if (selection.isCollapsed) {
				if (clear || isCollapsedSelectionInCode(selection)) {
					this._clearSelectionAttributes(writer);
					return;
				}
				const linkedText = textAtCollapsedPosition(selection.getFirstPosition());
				if (linkedText?.hasAttribute(LINK_HREF)) {
					this._updateCollapsedLinkText(writer, linkedText, normalizedHref!, manualAttrs);
					writer.setSelectionAttribute(LINK_HREF, normalizedHref);
					for (const [key, value] of Object.entries(manualAttrs)) {
						if (value === true) writer.setSelectionAttribute(key, true);
						else writer.removeSelectionAttribute(key);
					}
					return;
				}
				writer.setSelectionAttribute(LINK_HREF, normalizedHref);
				for (const [key, value] of Object.entries(manualAttrs)) {
					if (value === true) writer.setSelectionAttribute(key, true);
					else writer.removeSelectionAttribute(key);
				}
				return;
			}

			const ranges = clear
				? getNonCodeTextRangesWithoutBoundaryWhitespace(selection)
				: this._contiguousSelectedLinkRanges(selection) ?? getNonCodeTextRangesWithoutBoundaryWhitespace(selection);
			for (const range of ranges) {
				if (clear) {
					this._removeLinkAttributes(writer, range);
				} else {
					writer.setAttribute(LINK_HREF, normalizedHref, range);
					for (const [key, value] of Object.entries(manualAttrs)) {
						if (value === true) writer.setAttribute(key, true, range);
						else writer.removeAttribute(key, range);
					}
				}
			}

			const caret = selection.getLastPosition();
			if (caret) writer.setSelection(caret);
			this._clearSelectionAttributes(writer);
		});
	}

	protected _getValue(): LinkCommandValue {
		return {
			href: this._currentHref(),
			decorators: this._currentManualDecoratorState(),
		};
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;
		if (!editor.model.schema.checkAttribute('$text', LINK_HREF)) return false;
		if (selectionIsInsideCodeBlock(selection)) return false;
		if (this._selectedLinkableElement()) return true;
		if (selection.isCollapsed) return !isCollapsedSelectionInCode(selection);
		return selectionHasNonCodeText(selection);
	}

	private _currentHref(): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const selectedElement = this._selectedLinkableElement();
		if (selectedElement) {
			const href = selectedElement.getAttribute(LINK_HREF);
			return typeof href === 'string' ? href : null;
		}
		return commonLinkHref(editor.model.selection);
	}

	private _currentManualDecoratorState(): Record<string, boolean> {
		const editor = this.editor;
		if (!editor) return {};
		const selection = editor.model.selection;
		const selectedElement = this._selectedLinkableElement();
		if (selectedElement) {
			return selectedManualDecoratorsFromAttributes(this._decorators, selectedElement.getAttributes());
		}
		if (selection.isCollapsed) {
			const text = textAtCollapsedPosition(selection.getFirstPosition());
			const attrs = new Map<string, unknown>(text?.getAttributes() ?? []);
			for (const [key, value] of selection.getAttributes()) attrs.set(key, value);
			return selectedManualDecoratorsFromAttributes(this._decorators, attrs.entries());
		}

		let attrs: Iterable<[string, unknown]> = [];
		const range = selection.getFirstRange();
		if (range) {
			for (const step of range.getWalker()) {
				if (step.type === 'text' && !step.item.textNode.hasAttribute('code')) {
					attrs = step.item.textNode.getAttributes();
					break;
				}
			}
		}
		return selectedManualDecoratorsFromAttributes(this._decorators, attrs);
	}

	private _manualAttributeValues(manual: Record<string, boolean>): Record<string, boolean> {
		const out: Record<string, boolean> = {};
		for (const decorator of this._decorators.manual) {
			out[decorator.modelAttribute] = manual[decorator.id] ?? decorator.defaultValue;
		}
		return out;
	}

	private _removeLinkAttributes(writer: model.Writer, range: model.Range): void {
		writer.removeAttribute(LINK_HREF, range);
		writer.removeAttribute(LINK_HTML_ATTRIBUTES, range);
		for (const decorator of this._decorators.manual) writer.removeAttribute(decorator.modelAttribute, range);
	}

	private _removeLinkAttributesFromElement(writer: model.Writer, element: model.Element): void {
		writer.removeAttribute(LINK_HREF, element);
		writer.removeAttribute(LINK_HTML_ATTRIBUTES, element);
		for (const decorator of this._decorators.manual) writer.removeAttribute(decorator.modelAttribute, element);
	}

	private _updateCollapsedLinkText(
		writer: model.Writer,
		text: model.Text,
		normalizedHref: string,
		manualAttrs: Record<string, boolean>,
	): void {
		const linkRange = getContiguousLinkRange(text);
		const previousHref = text.getAttribute(LINK_HREF);
		const visibleText = getTextFromRange(linkRange);

		const previousDisplayText = typeof previousHref === 'string' ? displayTextForHref(previousHref) : null;
		if (
			typeof previousHref === 'string' &&
			normalizedHref !== previousHref &&
			(visibleText === previousHref || visibleText === previousDisplayText)
		) {
			const parent = linkRange.start.parent;
			const offset = linkRange.start.offset;
			const attrs = Object.fromEntries(text.getAttributes());
			attrs[LINK_HREF] = normalizedHref;
			for (const [key, value] of Object.entries(manualAttrs)) {
				if (value === true) attrs[key] = true;
				else delete attrs[key];
			}

			writer.remove(linkRange);
			const inserted = writer.insertText(displayTextForHref(normalizedHref), attrs, parent, offset);
			writer.setSelection(writer.createPositionAfter(inserted));
			return;
		}

		writer.setAttribute(LINK_HREF, normalizedHref, linkRange);
		for (const [key, value] of Object.entries(manualAttrs)) {
			if (value === true) writer.setAttribute(key, true, linkRange);
			else writer.removeAttribute(key, linkRange);
		}
	}

	private _contiguousSelectedLinkRanges(selection: model.Selection): model.Range[] | null {
		const ranges: model.Range[] = [];
		let expectedHref: string | null = null;
		let sawSelectedText = false;

		for (const selectionRange of selection.getRanges()) {
			for (const entry of getTextRangeEntries(selectionRange)) {
				if (isCodeText(entry.text)) continue;
				if (!entry.rangeText) continue;

				sawSelectedText = true;
				const href = entry.text.getAttribute(LINK_HREF);
				if (typeof href !== 'string') return null;

				if (expectedHref === null) expectedHref = href;
				else if (expectedHref !== href) return null;

				const linkRange = getContiguousLinkRange(entry.text);
				if (ranges.some(range => range.isEqual(linkRange))) continue;
				ranges.push(linkRange);
			}
		}

		return sawSelectedText && ranges.length > 0 ? ranges : null;
	}

	private _selectedLinkableElement(): model.Element | null {
		const editor = this.editor;
		if (!editor) return null;
		const selected = editor.model.selection.getSelectedElement();
		if (!(selected instanceof model.Element)) return null;
		if (editor.model.schema.checkAttribute(selected, LINK_HREF) || selected.hasAttribute(LINK_HREF)) return selected;
		return null;
	}

	private _clearSelectionAttributes(writer: model.Writer): void {
		writer.removeSelectionAttribute(LINK_HREF);
		writer.removeSelectionAttribute(LINK_HTML_ATTRIBUTES);
		for (const decorator of this._decorators.manual) writer.removeSelectionAttribute(decorator.modelAttribute);
	}
}

function selectionIsInsideCodeBlock(selection: model.Selection): boolean {
	const first = selection.getFirstPosition();
	const last = selection.getLastPosition();
	return Boolean(first && last && isInsideCodeBlock(first) && isInsideCodeBlock(last));
}

function isInsideCodeBlock(position: model.Position): boolean {
	let parent: model.Element | model.DocumentFragment | null = position.parent;
	while (parent instanceof model.Element) {
		if (parent.name === 'codeBlock') return true;
		parent = parent.parent as model.Element | model.DocumentFragment | null;
	}
	return false;
}

export function getLinkCommandDecorators(editor: import('@editor-clone/core').Editor): LinkDecoratorSet {
	return readLinkDecorators(editor);
}

export function getRuntimeAttributesForText(
	href: string,
	decorators: LinkDecoratorSet,
	text: model.Text,
): Record<string, string> {
	return computeLinkRuntimeAttributes(href, decorators, text.getAttributes()).view;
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

function getTextFromRange(range: model.Range): string {
	let text = '';
	for (const step of range.getWalker()) {
		if (step.type === 'text') text += step.item.textNode.data;
	}
	return text;
}

function displayTextForHref(href: string): string {
	return href.toLowerCase().startsWith('mailto:') ? href.slice('mailto:'.length) : href;
}
