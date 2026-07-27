// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { HTML_CLASSES_ATTRIBUTE } from './constants.js';

const GHS_HTML_OBJECT_MODEL = 'htmlObject';
const GHS_HTML_CONTENT_ATTRIBUTE = 'htmlContent';
const TABLE_MODEL = 'table';
const TABLE_ATTRIBUTES_ATTRIBUTE = 'tableAttributes';
const LIST_MODEL = 'list';
const LIST_TYPE_ATTRIBUTE = 'listType';
const BULLETED_LIST = 'bulleted';
const NUMBERED_LIST = 'numbered';
const BLOCK_QUOTE_MODEL = 'blockQuote';
const BLOCK_QUOTE_VIEW = 'blockquote';

export function getSelectedStyleBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	const addBlock = (block: model.Element | null): void => {
		if (!block || !isStyleBlock(document.schema, block) || seen.has(block)) return;
		seen.add(block);
		blocks.push(block);
	};

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			addBlock(styleBlockAtPosition(document.schema, range.start, false));
			continue;
		}

		addFullyCoveredAncestorTables(range, addBlock);
		addBlock(styleBlockAtPosition(document.schema, range.start, false));

		for (const step of range.getWalker()) {
			if (step.type === 'elementStart') {
				addBlock(step.item);
			}
		}

		addBlock(styleBlockAtPosition(document.schema, range.end, true));
	}

	return blocks;
}

export function viewElementNameForModelBlock(block: model.Element): string | null {
	if (block.name === 'paragraph') return 'p';
	if (block.name === 'table') return 'table';
	if (block.name === BLOCK_QUOTE_MODEL) return BLOCK_QUOTE_VIEW;
	if (block.name === LIST_MODEL) return listTypeToViewName(block.getAttribute(LIST_TYPE_ATTRIBUTE));
	if (isGhsRawHtmlObject(block)) return readRawHtmlRootName(block);
	const heading = /^heading([1-6])$/.exec(block.name);
	if (heading) return `h${heading[1]}`;
	return null;
}

export function modelNameForViewElementName(viewName: string): string | null {
	if (viewName === 'p') return 'paragraph';
	if (viewName === 'table') return 'table';
	if (viewName === BLOCK_QUOTE_VIEW) return BLOCK_QUOTE_MODEL;
	if (viewName === 'ul' || viewName === 'ol') return LIST_MODEL;
	if (/^h[1-6]$/.test(viewName)) return `heading${viewName.slice(1)}`;
	return null;
}

export function readStyleBlockClassString(block: model.Element): string {
	if (isGhsRawHtmlObject(block)) return readRawHtmlRootClass(block);
	if (block.name === TABLE_MODEL) return readTableClassString(block);
	const value = block.getAttribute(HTML_CLASSES_ATTRIBUTE);
	return typeof value === 'string' ? value : '';
}

export function writeStyleBlockClassString(
	writer: model.Writer,
	block: model.Element,
	next: string,
): void {
	if (isGhsRawHtmlObject(block)) {
		const html = block.getAttribute(GHS_HTML_CONTENT_ATTRIBUTE);
		if (typeof html !== 'string') return;
		writer.setAttribute(GHS_HTML_CONTENT_ATTRIBUTE, writeRawHtmlRootClass(html, next), block);
		return;
	}

	if (block.name === TABLE_MODEL) {
		writeTableClassString(writer, block, next);
		return;
	}

	if (next) writer.setAttribute(HTML_CLASSES_ATTRIBUTE, next, block);
	else writer.removeAttribute(HTML_CLASSES_ATTRIBUTE, block);
}

function listTypeToViewName(value: unknown): 'ul' | 'ol' {
	return value === NUMBERED_LIST ? 'ol' : 'ul';
}

function styleBlockAtPosition(
	schema: model.Schema,
	position: model.Position,
	preferPrevious: boolean,
): model.Element | null {
	let parent: model.Element | model.DocumentFragment | null;
	try {
		parent = position.parent;
	} catch {
		return null;
	}
	if (parent instanceof model.RootElement) {
		const adjacent = preferPrevious
			? (position.nodeBefore ?? position.nodeAfter)
			: (position.nodeAfter ?? position.nodeBefore);
		return adjacent instanceof model.Element && isStyleBlock(schema, adjacent) ? adjacent : null;
	}
	let block: model.Element | null = parent instanceof model.Element ? parent : null;
	while (block) {
		if (isStyleBlock(schema, block)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function addFullyCoveredAncestorTables(range: model.Range, addBlock: (block: model.Element | null) => void): void {
	const startTables = tableAncestorsAtPosition(range.start);
	const endTables = tableAncestorsAtPosition(range.end);

	for (const table of startTables) {
		if (!endTables.includes(table)) continue;
		if (!rangeCoversElementContents(range, table)) continue;
		addBlock(table);
	}
}

function tableAncestorsAtPosition(position: model.Position): model.Element[] {
	let parent: model.Element | model.DocumentFragment | null;
	try {
		parent = position.parent;
	} catch {
		return [];
	}
	const tables: model.Element[] = [];
	let current = parent instanceof model.Element ? parent : null;
	while (current) {
		if (current.name === TABLE_MODEL) tables.push(current);
		current = current.parent instanceof model.Element ? current.parent : null;
	}
	return tables;
}

function rangeCoversElementContents(range: model.Range, element: model.Element): boolean {
	const first = firstDeepContentPosition(element);
	const last = lastDeepContentPosition(element);
	if (!first || !last || first.root !== range.root || last.root !== range.root) return false;
	const startsAtOrBeforeFirst = range.start.isBefore(first) || range.start.isEqual(first);
	const endsAtOrAfterLast = range.end.isAfter(last) || range.end.isEqual(last);
	return startsAtOrBeforeFirst && endsAtOrAfterLast;
}

function firstDeepContentPosition(element: model.Element): model.Position | null {
	let current: model.Element = element;
	while (current.childCount > 0) {
		const child = current.getChild(0);
		if (child instanceof model.Element) {
			current = child;
			continue;
		}
		return model.Position.fromParentAndOffset(current, 0);
	}
	return model.Position.fromParentAndOffset(current, 0);
}

function lastDeepContentPosition(element: model.Element): model.Position | null {
	let current: model.Element = element;
	while (current.childCount > 0) {
		const child = current.getChild(current.childCount - 1);
		if (child instanceof model.Element) {
			current = child;
			continue;
		}
		return model.Position.fromParentAndOffset(current, current.maxOffset);
	}
	return model.Position.fromParentAndOffset(current, current.maxOffset);
}

function isStyleBlock(schema: model.Schema, block: model.Element): boolean {
	return (schema.isBlock(block) && schema.checkAttribute(block, HTML_CLASSES_ATTRIBUTE)) || isGhsRawHtmlObject(block);
}

function isGhsRawHtmlObject(block: model.Element): boolean {
	return block.name === GHS_HTML_OBJECT_MODEL && typeof block.getAttribute(GHS_HTML_CONTENT_ATTRIBUTE) === 'string';
}

function readTableClassString(block: model.Element): string {
	const attrs = readAttributeRecord(block.getAttribute(TABLE_ATTRIBUTES_ATTRIBUTE));
	if (typeof attrs.class === 'string') return attrs.class;
	const value = block.getAttribute(HTML_CLASSES_ATTRIBUTE);
	return typeof value === 'string' ? value : '';
}

function writeTableClassString(writer: model.Writer, block: model.Element, next: string): void {
	const attrs = readAttributeRecord(block.getAttribute(TABLE_ATTRIBUTES_ATTRIBUTE));
	if (next) attrs.class = next;
	else delete attrs.class;

	if (Object.keys(attrs).length > 0) {
		writer.setAttribute(TABLE_ATTRIBUTES_ATTRIBUTE, attrs, block);
	} else {
		writer.removeAttribute(TABLE_ATTRIBUTES_ATTRIBUTE, block);
	}

	if (block.hasAttribute(HTML_CLASSES_ATTRIBUTE)) {
		writer.removeAttribute(HTML_CLASSES_ATTRIBUTE, block);
	}
}

function readAttributeRecord(value: unknown): Record<string, string> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const out: Record<string, string> = {};
	for (const [key, raw] of Object.entries(value)) {
		if (raw == null) continue;
		out[key] = String(raw);
	}
	return out;
}

function readRawHtmlRootName(block: model.Element): string | null {
	const html = block.getAttribute(GHS_HTML_CONTENT_ATTRIBUTE);
	if (typeof html !== 'string') return null;
	return readRootElement(html)?.name ?? null;
}

function readRawHtmlRootClass(block: model.Element): string {
	const html = block.getAttribute(GHS_HTML_CONTENT_ATTRIBUTE);
	if (typeof html !== 'string') return '';
	return readRootElement(html)?.className ?? '';
}

function writeRawHtmlRootClass(html: string, classString: string): string {
	if (typeof DOMParser === 'function') {
		const parser = new DOMParser();
		const document = parser.parseFromString(html, 'text/html');
		const root = document.body.firstElementChild;
		if (root) {
			if (classString) root.setAttribute('class', classString);
			else root.removeAttribute('class');
			return root.outerHTML;
		}
	}

	const openingTag = /^<([A-Za-z][\w:-]*)([^>]*)>/u.exec(html);
	if (!openingTag) return html;
	const tag = openingTag[1]!;
	const attributes = openingTag[2] ?? '';
	const withoutClass = attributes
		.replace(/\sclass\s*=\s*"[^"]*"/iu, '')
		.replace(/\sclass\s*=\s*'[^']*'/iu, '')
		.replace(/\sclass\s*=\s*[^\s>]+/iu, '');
	const classAttr = classString ? ` class="${escapeHtmlAttribute(classString)}"` : '';
	return html.replace(openingTag[0], `<${tag}${withoutClass}${classAttr}>`);
}

function readRootElement(html: string): { name: string; className: string } | null {
	if (typeof DOMParser === 'function') {
		const parser = new DOMParser();
		const document = parser.parseFromString(html, 'text/html');
		const root = document.body.firstElementChild;
		if (root) {
			return {
				name: root.tagName.toLowerCase(),
				className: root.getAttribute('class') ?? '',
			};
		}
	}

	const openingTag = /^<([A-Za-z][\w:-]*)([^>]*)>/u.exec(html);
	if (!openingTag) return null;
	const classMatch = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/iu.exec(openingTag[2] ?? '');
	return {
		name: openingTag[1]!.toLowerCase(),
		className: classMatch?.[1] ?? classMatch?.[2] ?? classMatch?.[3] ?? '',
	};
}

function escapeHtmlAttribute(value: string): string {
	return value.replace(/[&"<]/g, ch => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[ch]!);
}
