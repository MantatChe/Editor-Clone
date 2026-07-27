// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';

const HTML_PARSER_SHAPE_SENSITIVE_TAGS = new Set([
	'caption',
	'col',
	'colgroup',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
]);
const SYNTHETIC_XMLNS_URI_PREFIX = 'urn:editor-clone-ghs-prefix:';

/** Builds a view RawElement from preserved outerHTML for data downcast. */
export function createRawViewElementFromHtml(html: string, viewDoc: view.ViewDocument): view.RawElement {
	type RawElementWithDom = view.RawElement & { _domValue: Node | null };

	if (typeof globalThis.DOMParser !== 'function') {
		const fallback = new view.RawElement(viewDoc, 'span') as RawElementWithDom;
		fallback._domValue = globalThis.document?.createElement('span') ?? null;
		return fallback;
	}

	const parser = new globalThis.DOMParser();
	const document = parser.parseFromString(html, 'text/html');
	let element = document.body.firstElementChild;
	const xmlElement =
		element && shouldUseShapePreservingXmlParse(html, element) ? parseShapePreservingXmlRoot(parser, html) : null;
	const shouldCloneAsHtmlTree = hasPrefixedTagName(html);
	if (xmlElement) {
		element = xmlElement;
		if (!shouldCloneAsHtmlTree) {
			removeSyntheticNamespaceDeclarations(element);
		}
	}
	if (!element) {
		return new view.RawElement(viewDoc, 'span');
	}

	const raw = new view.RawElement(viewDoc, element.tagName.toLowerCase()) as RawElementWithDom;
	raw._domValue = shouldCloneAsHtmlTree ? cloneElementIntoHtmlDocument(element) : element.cloneNode(true);
	return raw;
}

function parseShapePreservingXmlRoot(parser: DOMParser, html: string): Element | null {
	const withSyntheticNamespaces = addSyntheticNamespaceDeclarations(html);
	if (withSyntheticNamespaces !== html) {
		const retriedDocument = parser.parseFromString(withSyntheticNamespaces, 'application/xhtml+xml');
		if (!retriedDocument.querySelector('parsererror')) return retriedDocument.documentElement ?? null;
	}

	const document = parser.parseFromString(html, 'application/xhtml+xml');
	if (document.querySelector('parsererror')) return null;
	return document.documentElement ?? null;
}

function shouldUseShapePreservingXmlParse(html: string, htmlRoot: Element): boolean {
	if (htmlRoot.tagName.toLowerCase() === 'template' && hasNonEmptyTemplateContent(html)) {
		return true;
	}
	if (isSelfClosingRootElement(html)) {
		return true;
	}

	const sourceTags = extractStartTagNames(html);
	if (!sourceTags.some(shouldTryShapePreservingTag)) return false;

	const parsedTags = new Set(extractStartTagNames(htmlRoot.outerHTML));
	return sourceTags.some(tag => shouldTryShapePreservingTag(tag) && !parsedTags.has(tag));
}

function isSelfClosingRootElement(html: string): boolean {
	return /^\s*<\s*[a-zA-Z][\w:-]*\b(?:\s+[^<>]*?)?\/\s*>\s*$/u.test(html);
}

function shouldTryShapePreservingTag(tag: string): boolean {
	return HTML_PARSER_SHAPE_SENSITIVE_TAGS.has(tag) || /[:_]/.test(tag);
}

function hasPrefixedTagName(html: string): boolean {
	return extractStartTagNames(html).some(tag => tag.includes(':'));
}

function hasNonEmptyTemplateContent(html: string): boolean {
	return /<\s*template\b[^>]*>[\s\S]*\S[\s\S]*<\s*\/\s*template\s*>/i.test(html);
}

function extractStartTagNames(html: string): string[] {
	const names: string[] = [];
	const tagRe = /<\s*([a-zA-Z][\w:-]*)\b/g;
	for (const match of html.matchAll(tagRe)) {
		names.push((match[1] ?? '').toLowerCase());
	}
	return names;
}

function addSyntheticNamespaceDeclarations(html: string): string {
	const prefixes = extractTagPrefixes(html).filter(prefix => !hasExplicitNamespaceDeclaration(html, prefix));
	if (prefixes.length === 0) return html;

	const declarations = prefixes
		.map(prefix => ` xmlns:${prefix}="${SYNTHETIC_XMLNS_URI_PREFIX}${prefix}"`)
		.join('');
	return html.replace(/<\s*([a-zA-Z][\w:-]*)([^>]*)>/, (_match, tagName: string, rest: string) => {
		return `<${tagName}${declarations}${rest}>`;
	});
}

function extractTagPrefixes(html: string): string[] {
	const prefixes = new Set<string>();
	const tagRe = /<\s*([a-zA-Z][\w.-]*):[a-zA-Z][\w.:-]*/g;
	for (const match of html.matchAll(tagRe)) {
		const prefix = (match[1] ?? '').toLowerCase();
		if (!prefix || prefix === 'xml' || prefix === 'xmlns') continue;
		prefixes.add(prefix);
	}
	return [...prefixes];
}

function hasExplicitNamespaceDeclaration(html: string, prefix: string): boolean {
	return new RegExp(`\\sxmlns:${escapeRegExp(prefix)}\\s*=`, 'i').test(html);
}

function removeSyntheticNamespaceDeclarations(root: Element): void {
	for (const element of [root, ...root.querySelectorAll('*')]) {
		for (const attribute of [...element.attributes]) {
			if (
				attribute.name.toLowerCase().startsWith('xmlns:') &&
				attribute.value.startsWith(SYNTHETIC_XMLNS_URI_PREFIX)
			) {
				element.removeAttribute(attribute.name);
			}
		}
	}
}

function cloneElementIntoHtmlDocument(element: Element): Element {
	const doc = globalThis.document ?? element.ownerDocument;
	const clone = doc.createElement(element.tagName.toLowerCase());

	for (const attribute of [...element.attributes]) {
		if (isSyntheticNamespaceDeclaration(attribute)) continue;
		clone.setAttribute(attribute.name, attribute.value);
	}

	for (const child of [...element.childNodes]) {
		const clonedChild = cloneNodeIntoHtmlDocument(child, doc);
		if (clonedChild) clone.appendChild(clonedChild);
	}

	return clone;
}

function cloneNodeIntoHtmlDocument(node: Node, doc: Document): Node | null {
	if (node.nodeType === Node.TEXT_NODE) return doc.createTextNode(node.textContent ?? '');
	if (node.nodeType === Node.ELEMENT_NODE) return cloneElementIntoHtmlDocument(node as Element);
	return null;
}

function isSyntheticNamespaceDeclaration(attribute: Attr): boolean {
	return (
		attribute.name.toLowerCase().startsWith('xmlns:') &&
		attribute.value.startsWith(SYNTHETIC_XMLNS_URI_PREFIX)
	);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
