// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';

const LINK_HREF = 'linkHref';
const LINK_HTML_ATTRIBUTES = 'linkHtmlAttributes';
const TABLE_CELL_SELECTED = 'tableCellSelected';
const GHS_HTML_OBJECT_MODEL = 'htmlObject';
const GHS_HTML_CONTENT_ATTRIBUTE = 'htmlContent';

/**
 * Removes every model text attribute registered as `isFormatting: true`.
 *
 * Non-formatting attributes are preserved by construction. Future link/comment
 * features should simply avoid the formatting flag and this command will leave
 * their attributes in place.
 */
export default class RemoveFormatCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		const attributeNames = formattingAttributesForText(editor.model.schema);
		const selectedCellTextEntries = selectedTableCellTextEntries(editor.model);
		const selectedRanges = [...editor.model.selection.getRanges()];
		const htmlFormattingObjects = htmlFormattingObjectsInRanges(selectedRanges);
		if (
			attributeNames.length === 0 &&
			!selectionHasLinkHtmlFormatting(editor.model.selection) &&
			!textEntriesHaveFormatting(selectedCellTextEntries, attributeNames) &&
			htmlFormattingObjects.length === 0
		)
			return;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			const activeCellTextEntries = selectedTableCellTextEntries(editor.model);

			if (activeCellTextEntries.length > 0) {
				for (const entry of activeCellTextEntries) {
					for (const attributeName of attributeNames) {
						writer.removeAttribute(attributeName, entry.range);
					}
					removeLinkHtmlFormatting(writer, entry.text, entry.range);
				}
			} else if (!selection.isCollapsed) {
				const ranges = [...selection.getRanges()];
				for (const range of ranges) {
					for (const entry of getTextRanges(range)) {
						for (const attributeName of attributeNames) {
							writer.removeAttribute(attributeName, entry.range);
						}
					}
				}
				for (const range of ranges) {
					for (const entry of getTextRanges(range)) {
						removeLinkHtmlFormatting(writer, entry.text, entry.range);
					}
				}
			} else {
				const linkText = textAtCollapsedPosition(selection.getFirstPosition());
				if (linkText) {
					for (const entry of getTextRanges(contiguousLinkRange(linkText))) {
						removeLinkHtmlFormatting(writer, entry.text, entry.range);
					}
				}
			}

			applyHtmlObjectFormattingRemoval(writer, htmlFormattingObjects);

			const caret = selection.getLastPosition();
			if (caret) writer.setSelection(caret);
			for (const attributeName of attributeNames) {
				writer.removeSelectionAttribute(attributeName);
			}
			removeSelectionLinkHtmlFormatting(writer, selection);
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const selection = editor.model.selection;

		const attributeNames = formattingAttributesForText(editor.model.schema);
		const selectedCellTextEntries = selectedTableCellTextEntries(editor.model);
		if (selectedCellTextEntries.length > 0) {
			return textEntriesHaveFormatting(selectedCellTextEntries, attributeNames);
		}

		if (selection.isCollapsed) {
			if (attributeNames.some(attributeName => selection.hasAttribute(attributeName))) return true;
			if (hasLinkHtmlFormatting(selection.getAttribute(LINK_HTML_ATTRIBUTES))) return true;
			const linkText = textAtCollapsedPosition(selection.getFirstPosition());
			return !!linkText && hasLinkHtmlFormatting(linkText.getAttribute(LINK_HTML_ATTRIBUTES));
		}

		for (const range of selection.getRanges()) {
			if (htmlFormattingObjectsInRange(range).length > 0) return true;
			for (const entry of getTextRanges(range)) {
				for (const attributeName of attributeNames) {
					if (entry.text.hasAttribute(attributeName)) return true;
				}
				if (hasLinkHtmlFormatting(entry.text.getAttribute(LINK_HTML_ATTRIBUTES))) return true;
			}
		}
		return false;
	}
}

function selectedTableCellTextEntries(document: model.Document): Array<{ text: model.Text; range: model.Range }> {
	const root = document.getRoot('main');
	if (!root) return [];
	const entries: Array<{ text: model.Text; range: model.Range }> = [];
	for (const cell of selectedTableCells(root)) {
		entries.push(...getTextRanges(model.Range.createIn(cell)));
	}
	return entries;
}

function selectedTableCells(container: model.Element | model.DocumentFragment): model.Element[] {
	const cells: model.Element[] = [];
	for (const child of container.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (child.getAttribute(TABLE_CELL_SELECTED) === true) cells.push(child);
		cells.push(...selectedTableCells(child));
	}
	return cells;
}

function textEntriesHaveFormatting(
	entries: readonly { readonly text: model.Text; readonly range: model.Range }[],
	attributeNames: readonly string[],
): boolean {
	for (const entry of entries) {
		for (const attributeName of attributeNames) {
			if (entry.text.hasAttribute(attributeName)) return true;
		}
		if (hasLinkHtmlFormatting(entry.text.getAttribute(LINK_HTML_ATTRIBUTES))) return true;
	}
	return false;
}

function selectionHasLinkHtmlFormatting(selection: model.Selection): boolean {
	if (selection.isCollapsed) {
		if (hasLinkHtmlFormatting(selection.getAttribute(LINK_HTML_ATTRIBUTES))) return true;
		const linkText = textAtCollapsedPosition(selection.getFirstPosition());
		return !!linkText && hasLinkHtmlFormatting(linkText.getAttribute(LINK_HTML_ATTRIBUTES));
	}
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			if (hasLinkHtmlFormatting(entry.text.getAttribute(LINK_HTML_ATTRIBUTES))) return true;
		}
	}
	return false;
}

function htmlFormattingObjectsInRanges(ranges: readonly model.Range[]): model.Element[] {
	const out: model.Element[] = [];
	const seen = new Set<model.Element>();
	for (const range of ranges) {
		for (const element of htmlFormattingObjectsInRange(range)) {
			if (seen.has(element)) continue;
			seen.add(element);
			out.push(element);
		}
	}
	return out;
}

function htmlFormattingObjectsInRange(range: model.Range): model.Element[] {
	const out: model.Element[] = [];
	try {
		for (const step of range.getWalker()) {
			if (step.type === 'elementStart' && htmlObjectFormattingAction(step.item)) {
				out.push(step.item);
			}
		}
	} catch {
		// Malformed / detached ranges should not make remove-format crash.
	}
	return out;
}

function applyHtmlObjectFormattingRemoval(writer: model.Writer, elements: readonly model.Element[]): void {
	for (let index = elements.length - 1; index >= 0; index--) {
		const element = elements[index]!;
		if (!element.parent) continue;
		const action = htmlObjectFormattingAction(element);
		if (!action) continue;
		if (action.kind === 'remove') writer.remove(element);
		else writer.setAttribute(GHS_HTML_CONTENT_ATTRIBUTE, action.html, element);
	}
}

type HtmlObjectFormattingAction = { readonly kind: 'remove' } | { readonly kind: 'set'; readonly html: string };

function htmlObjectFormattingAction(element: model.Element): HtmlObjectFormattingAction | null {
	if (element.name !== GHS_HTML_OBJECT_MODEL || element.childCount > 0) return null;
	const html = element.getAttribute(GHS_HTML_CONTENT_ATTRIBUTE);
	if (typeof html !== 'string' || !html.trim()) return null;
	return formattingActionForHtml(html);
}

function formattingActionForHtml(html: string): HtmlObjectFormattingAction | null {
	if (typeof globalThis.DOMParser === 'function') {
		const document = new globalThis.DOMParser().parseFromString(html, 'text/html');
		const element = document.body.firstElementChild;
		if (!element || element.nextElementSibling) return null;
		let changed = stripDomFormattingAttributes(element);
		if (isEmptyFormattingOnlyDomElement(element)) return { kind: 'remove' };
		if (!changed) return null;
		return { kind: 'set', html: element.outerHTML };
	}

	const match = /^<\s*([a-z][\w:-]*)\b([^>]*)>\s*<\/\s*\1\s*>$/i.exec(html.trim());
	if (!match?.[1]) return null;
	if (!EMPTY_INLINE_FORMATTING_ELEMENTS.has(match[1].toLowerCase())) return null;
	const attrs = match[2] ?? '';
	for (const attr of attrs.matchAll(/\s+([a-zA-Z_:][\w:.-]*)\s*=/g)) {
		if (!EMPTY_FORMATTING_ATTRIBUTES.has((attr[1] ?? '').toLowerCase())) return null;
	}
	return { kind: 'remove' };
}

function stripDomFormattingAttributes(root: Element): boolean {
	let changed = false;
	for (const element of [root, ...root.querySelectorAll('*')]) {
		for (const attribute of EMPTY_FORMATTING_ATTRIBUTES) {
			if (element.hasAttribute(attribute)) {
				element.removeAttribute(attribute);
				changed = true;
			}
		}
	}
	return changed;
}

function isEmptyFormattingOnlyDomElement(element: Element): boolean {
	if (!EMPTY_INLINE_FORMATTING_ELEMENTS.has(element.tagName.toLowerCase())) return false;
	if ((element.textContent ?? '').trim().length > 0) return false;
	if (element.children.length > 0) return false;
	return element.attributes.length === 0;
}

const EMPTY_INLINE_FORMATTING_ELEMENTS = new Set(['span', 'font', 'b', 'strong', 'i', 'em', 'u', 's', 'mark', 'small']);
const EMPTY_FORMATTING_ATTRIBUTES = new Set(['class', 'style']);

function formattingAttributesForText(schema: model.Schema): string[] {
	return schema.getFormattingAttributes().filter(attributeName => schema.checkAttribute('$text', attributeName));
}

function getTextRanges(range: model.Range): Array<{ text: model.Text; range: model.Range }> {
	const ranges: Array<{ text: model.Text; range: model.Range }> = [];
	try {
		for (const step of range.getWalker()) {
			if (step.type === 'text') {
				ranges.push({
					text: step.item.textNode,
					range: new model.Range(step.previousPosition, step.nextPosition),
				});
			}
		}
	} catch {
		const node = range.start.nodeAfter ?? range.start.nodeBefore;
		if (node instanceof model.Text) ranges.push({ text: node, range: model.Range.createOn(node) });
	}
	return ranges;
}

function removeLinkHtmlFormatting(writer: model.Writer, text: model.Text, range: model.Range): void {
	const raw = text.getAttribute(LINK_HTML_ATTRIBUTES);
	if (!hasLinkHtmlFormatting(raw)) return;
	const next = { ...(raw as Record<string, string>) };
	delete next.class;
	delete next.style;
	if (Object.keys(next).length > 0) writer.setAttribute(LINK_HTML_ATTRIBUTES, next, range);
	else writer.removeAttribute(LINK_HTML_ATTRIBUTES, range);
}

function removeSelectionLinkHtmlFormatting(writer: model.Writer, selection: model.Selection): void {
	const raw = selection.getAttribute(LINK_HTML_ATTRIBUTES);
	if (!hasLinkHtmlFormatting(raw)) return;
	const next = { ...(raw as Record<string, string>) };
	delete next.class;
	delete next.style;
	if (Object.keys(next).length > 0) writer.setSelectionAttribute(LINK_HTML_ATTRIBUTES, next);
	else writer.removeSelectionAttribute(LINK_HTML_ATTRIBUTES);
}

function hasLinkHtmlFormatting(value: unknown): value is Record<string, string> {
	return (
		!!value &&
		typeof value === 'object' &&
		!Array.isArray(value) &&
		(typeof (value as Record<string, unknown>).class === 'string' ||
			typeof (value as Record<string, unknown>).style === 'string')
	);
}

function textAtCollapsedPosition(position: model.Position | null): model.Text | null {
	if (!position) return null;
	const textNode = position.textNode ?? position.nodeBefore ?? position.nodeAfter;
	return textNode instanceof model.Text ? textNode : null;
}

function contiguousLinkRange(text: model.Text): model.Range {
	const parent = text.parent;
	const index = text.index;
	const href = text.getAttribute(LINK_HREF);
	if (!(parent instanceof model.Element) || index === null) return model.Range.createOn(text);

	let start = index;
	let end = index + 1;
	while (start > 0 && sameLinkSibling(parent.getChild(start - 1), href)) start--;
	while (end < parent.childCount && sameLinkSibling(parent.getChild(end), href)) end++;
	const startNode = parent.getChild(start);
	const endNode = parent.getChild(end - 1);
	if (!(startNode instanceof model.Text) || !(endNode instanceof model.Text)) return model.Range.createOn(text);
	return new model.Range(
		model.Position.fromParentAndOffset(parent, startNode.startOffset ?? 0),
		model.Position.fromParentAndOffset(parent, (endNode.startOffset ?? 0) + endNode.offsetSize),
	);
}

function sameLinkSibling(node: model.Node | null | undefined, href: unknown): boolean {
	return node instanceof model.Text && node.getAttribute(LINK_HREF) === href;
}
