// SPDX-License-Identifier: MIT

import type { ViewDocumentFragment } from '../view/documentfragment.js';
import ViewElement from '../view/element.js';
import EmptyElement from '../view/emptyelement.js';
import RawElement from '../view/rawelement.js';
import ViewText from '../view/text.js';
import AttributeElement from '../view/attributeelement.js';
import type ViewNode from '../view/node.js';
import { HTML_COMMENT_DATA_ATTR, HTML_COMMENT_VIEW, formatHtmlComment } from './htmlcommentutils.js';
import { isValidDomAttributeName } from '../view/domattributes.js';

const VOID_ELEMENTS = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'param',
	'source',
	'track',
	'wbr',
]);

/**
 * Serializes a view subtree to an HTML string with proper text escaping.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#serialising-html-fragments
 */
export class HtmlWriter {
	getHtml(fragment: ViewDocumentFragment): string {
		const parts: string[] = [];
		for (const child of fragment.getChildren()) {
			this._writeNode(child, parts);
		}
		return parts.join('');
	}

	writeElement(element: ViewElement, parts: string[]): void {
		this._writeElement(element, parts);
	}

	private _writeNode(node: ViewNode, parts: string[]): void {
		if (node instanceof ViewText) {
			parts.push(escapeText(node.data));
			return;
		}
		if (node instanceof ViewElement) {
			this._writeElement(node, parts);
		}
	}

	private _writeElement(element: ViewElement, parts: string[]): void {
		if (element instanceof RawElement && element._domValue instanceof Element) {
			parts.push(serializeRawDomElement(element._domValue));
			return;
		}

		if (isCommentOnlyParagraph(element)) {
			this._writeChildren(element, parts);
			return;
		}

		if (element instanceof EmptyElement && element.name === HTML_COMMENT_VIEW) {
			parts.push(formatHtmlComment(element.getAttribute(HTML_COMMENT_DATA_ATTR) ?? ''));
			return;
		}

		const tag = element.name;
		const attrs = this._serializeAttributes(element);
		const attrPart = attrs.length > 0 ? ` ${attrs}` : '';

		if (element instanceof EmptyElement && !VOID_ELEMENTS.has(tag)) {
			parts.push(`<${tag}${attrPart} />`);
			return;
		}

		if (element instanceof EmptyElement || VOID_ELEMENTS.has(tag)) {
			parts.push(`<${tag}${attrPart}>`);
			return;
		}

		parts.push(`<${tag}${attrPart}>`);
		this._writeChildren(element, parts);
		parts.push(`</${tag}>`);
	}

	private _writeChildren(element: ViewElement, parts: string[]): void {
		const children = [...element.getChildren()];
		for (let index = 0; index < children.length; index++) {
			const child = children[index]!;
			if (child instanceof AttributeElement) {
				const runEnd = findMergeableAttributeRunEnd(children, index);
				if (runEnd > index + 1) {
					this._writeMergedAttributeRun(children.slice(index, runEnd), parts);
					index = runEnd - 1;
					continue;
				}
			}
			this._writeNode(child, parts);
		}
	}

	private _writeMergedAttributeRun(elements: readonly ViewNode[], parts: string[]): void {
		const first = elements[0];
		if (!(first instanceof AttributeElement)) return;
		const tag = first.name;
		const attrs = this._serializeAttributes(first);
		const attrPart = attrs.length > 0 ? ` ${attrs}` : '';
		parts.push(`<${tag}${attrPart}>`);
		for (const element of elements) {
			if (element instanceof AttributeElement) this._writeChildren(element, parts);
			else this._writeNode(element, parts);
		}
		parts.push(`</${tag}>`);
	}

	private _serializeAttributes(element: ViewElement): string {
		const parts: string[] = [];
		const attributes = [...element.getAttributes()];
		if (element.name === 'ol' || element.name === 'ul') {
			attributes.sort(
				([a], [b]) => listAttributeRank(element, a) - listAttributeRank(element, b) || a.localeCompare(b),
			);
		}
		for (const [key, value] of attributes) {
			if (value == null) continue;
			if (!isValidDomAttributeName(key)) continue;
			parts.push(`${key}="${escapeAttribute(String(value), key)}"`);
		}
		return parts.join(' ');
	}
}

function serializeRawDomElement(element: Element): string {
	if (
		element.ownerDocument?.contentType.includes('xml') &&
		element.childNodes.length === 0 &&
		!VOID_ELEMENTS.has(element.tagName.toLowerCase())
	) {
		return serializeRawDomEmptyElement(element);
	}
	if (element.tagName.toLowerCase() !== 'template') {
		return element.outerHTML;
	}

	return serializeRawDomElementManual(element);
}

function serializeRawDomEmptyElement(element: Element): string {
	const tag = element.tagName.toLowerCase();
	const attributes = [...element.attributes]
		.map(attribute => `${attribute.name}="${escapeAttribute(attribute.value, attribute.name)}"`)
		.join(' ');
	const attrPart = attributes.length > 0 ? ` ${attributes}` : '';
	return `<${tag}${attrPart} />`;
}

function serializeRawDomElementManual(element: Element): string {
	const tag = element.tagName.toLowerCase();
	const attributes = [...element.attributes]
		.map(attribute => `${attribute.name}="${escapeAttribute(attribute.value, attribute.name)}"`)
		.join(' ');
	const attrPart = attributes.length > 0 ? ` ${attributes}` : '';
	if (VOID_ELEMENTS.has(tag)) {
		return `<${tag}${attrPart}>`;
	}
	return `<${tag}${attrPart}>${serializeRawDomChildren(element)}</${tag}>`;
}

function serializeRawDomChildren(element: Element): string {
	const childNodes = element.childNodes;
	const parts: string[] = [];
	for (let i = 0; i < childNodes.length; i++) {
		parts.push(serializeRawDomNode(childNodes[i]!));
	}
	return parts.join('');
}

function serializeRawDomNode(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) {
		return escapeText(node.textContent ?? '');
	}
	if (node.nodeType === Node.ELEMENT_NODE) {
		return serializeRawDomElementManual(node as Element);
	}
	return '';
}

function isCommentOnlyParagraph(element: ViewElement): boolean {
	if (element.name !== 'p') return false;
	const children = [...element.getChildren()];
	return (
		children.length > 0 &&
		children.every(child => child instanceof EmptyElement && child.name === HTML_COMMENT_VIEW)
	);
}

function listAttributeRank(element: ViewElement, key: string): number {
	const isLegalList = element.hasAttribute('data-editor-clone-legal-list');

	if (key === 'class') return 0;
	if (key.startsWith('data-editor-clone-') || key.startsWith('data-footnote-')) return 1;
	if (key === 'style') return isLegalList ? 5 : 2;
	if (key === 'start') return isLegalList ? 2 : 3;
	if (key === 'reversed') return isLegalList ? 3 : 4;
	if (key === 'type') return isLegalList ? 4 : 5;
	return 10;
}

function findMergeableAttributeRunEnd(children: readonly ViewNode[], startIndex: number): number {
	const first = children[startIndex];
	if (!(first instanceof AttributeElement)) return startIndex + 1;

	let end = startIndex + 1;
	while (end < children.length) {
		const next = children[end];
		if (next instanceof AttributeElement && sameSerializableAttributeElement(first, next)) {
			end++;
			continue;
		}
		const afterBreak = children[end + 1];
		if (
			next instanceof EmptyElement &&
			next.name === 'br' &&
			afterBreak instanceof AttributeElement &&
			sameSerializableAttributeElement(first, afterBreak)
		) {
			end += 2;
			continue;
		}
		break;
	}
	return end;
}

function sameSerializableAttributeElement(left: AttributeElement, right: AttributeElement): boolean {
	if (left.name !== right.name) return false;
	if (left._priority !== right._priority) return false;

	const leftAttributes = [...left.getAttributes()];
	const rightAttributes = [...right.getAttributes()];
	if (leftAttributes.length !== rightAttributes.length) return false;
	for (const [key, value] of leftAttributes) {
		if (right.getAttribute(key) !== value) return false;
	}
	return true;
}

const TEXT_ESCAPE_RE = /[&<>\u00A0\u00AD\u2002\u2003]/g;
const TEXT_ESCAPE_MAP: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'\u00A0': '&nbsp;',
	'\u00AD': '&shy;',
	'\u2002': '&ensp;',
	'\u2003': '&emsp;',
};

/**
 * Escape text content per HTML serialization rules.
 * Single-pass regex is ~2-3x faster than chained .replace() for large strings.
 */
export function escapeText(text: string): string {
	return text.replace(TEXT_ESCAPE_RE, ch => TEXT_ESCAPE_MAP[ch]!);
}

const ATTR_ESCAPE_RE = /[&"<>]/g;
const ID_ATTR_ESCAPE_RE = /[&"<]/g;
const ATTR_ESCAPE_MAP: Record<string, string> = {
	'&': '&amp;',
	'"': '&quot;',
	'<': '&lt;',
	'>': '&gt;',
};

/**
 * Escape attribute values per HTML serialization rules.
 */
export function escapeAttribute(value: string, attributeName?: string): string {
	const escapeRe = attributeName?.toLowerCase() === 'id' ? ID_ATTR_ESCAPE_RE : ATTR_ESCAPE_RE;
	return value.replace(escapeRe, ch => ATTR_ESCAPE_MAP[ch]!);
}
