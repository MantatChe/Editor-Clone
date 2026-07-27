// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { isUnsafeCssValue, priorities, stripCssComments } from '@editor-clone/utils';
import { HTML_ATTRIBUTES_ATTRIBUTE, HTML_CONTENT_ATTRIBUTE, HTML_OBJECT_MODEL } from './constants.js';
import {
	findGhsAllowRule,
	isGhsElementAllowed,
	readGhsConfig,
	type GhsAllowRule,
	type GhsAttributeValueMatcher,
	type GhsConfig,
} from './ghsconfig.js';
import { createRawViewElementFromHtml } from './rawviewelement.js';
import { serializeViewElementOuterHtml } from './serializeviewelement.js';

const KNOWN_BLOCK_VIEW_TO_MODEL: Readonly<Record<string, string>> = Object.freeze({
	p: 'paragraph',
	h1: 'heading1',
	h2: 'heading2',
	h3: 'heading3',
	h4: 'heading4',
	h5: 'heading5',
	h6: 'heading6',
});

export function registerGhsKnownElementAttributeUpcast(
	editor: import('@editor-clone/core').Editor,
	config: GhsConfig,
): void {
	for (const viewName of Object.keys(KNOWN_BLOCK_VIEW_TO_MODEL)) {
		editor.conversion.upcast.onElement(
			viewName,
			({ element }) => {
				const modelName = KNOWN_BLOCK_VIEW_TO_MODEL[element.name];
				if (!modelName || !editor.model.schema.isRegistered(modelName)) return null;
				if (!isGhsElementAllowed(element.name, config)) return null;
				const allowRule = findGhsAllowRule(element.name, config);
				if (!viewElementSatisfiesAllowRule(element, allowRule)) return null;
				const attributes = readAllowedKnownElementAttributes(element, allowRule);
				if (Object.keys(attributes).length === 0) return null;
				return {
					name: modelName,
					attributes: { [HTML_ATTRIBUTES_ATTRIBUTE]: attributes },
				};
			},
			priorities.high,
		);
	}
}

export function registerGhsKnownElementAttributeDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onAttribute(
		HTML_ATTRIBUTES_ATTRIBUTE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			if (!api.consumable.consume(data.item, `attribute:${HTML_ATTRIBUTES_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			writeKnownElementAttributes(
				api.writer,
				viewElement,
				normalizeKnownElementAttributes(data.oldValue),
				normalizeKnownElementAttributes(data.newValue),
			);
		},
		priorities.high,
	);
}

export function registerGhsKnownElementDirectAttributeSupport(
	editor: import('@editor-clone/core').Editor,
	config: GhsConfig,
): void {
	const attributes = directKnownElementAttributesAllowedByConfig(config);
	if (attributes.length === 0) return;

	editor.model.schema.extend('$block', { allowAttributes: attributes });
	registerGhsKnownElementDirectAttributeDowncast(editor.conversion.dataDowncast, config, attributes);
	registerGhsKnownElementDirectAttributeDowncast(editor.conversion.editingDowncast, config, attributes);
}

function registerGhsKnownElementDirectAttributeDowncast(
	dispatcher: conversion.DowncastDispatcher,
	config: GhsConfig,
	attributes: readonly string[],
): void {
	for (const attribute of attributes) {
		dispatcher.onAttribute(
			attribute,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				const value = sanitizeDirectKnownElementAttribute(attribute, data.newValue, viewElement.name, config);
				if (value === null && data.oldValue === undefined) return;
				if (!api.consumable.consume(data.item, `attribute:${attribute}`)) return;
				if (value === null) api.writer.removeAttribute(viewElement, attribute);
				else api.writer.setAttribute(viewElement, attribute, value);
			},
			priorities.high,
		);
	}
}

function directKnownElementAttributesAllowedByConfig(config: GhsConfig): string[] {
	const out = new Set<string>();
	for (const rule of config.allow ?? []) {
		if (rule.classes) out.add('class');
		if (rule.styles) out.add('style');
	}
	return [...out];
}

function sanitizeDirectKnownElementAttribute(
	name: string,
	value: unknown,
	viewName: string,
	config: GhsConfig,
): string | null {
	if (value === null || value === undefined) return null;
	const rule = findGhsAllowRule(viewName, config);
	if (!rule) return null;
	const domElement = createDomElementForDirectAttribute(viewName, name, String(value));
	if (!domElement) return sanitizeDirectKnownElementAttributeFallback(name, String(value), rule);
	consumeAllowedAttributes(domElement, rule);
	const sanitized = domElement.getAttribute(name);
	return sanitized && sanitized.trim() ? sanitized : null;
}

function createDomElementForDirectAttribute(viewName: string, name: string, value: string): Element | null {
	if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
	if (!isSafeHtmlAttributeName(name)) return null;
	const domElement = document.createElement(viewName);
	domElement.setAttribute(name, value);
	return domElement;
}

function sanitizeDirectKnownElementAttributeFallback(name: string, value: string, rule: GhsAllowRule): string | null {
	if (name === 'class') {
		if (rule.classes === true) return value.trim() || null;
		const allowedClasses = new Set(rule.classes ?? []);
		const classes = value.split(/\s+/).filter(className => className && allowedClasses.has(className));
		return classes.length > 0 ? classes.join(' ') : null;
	}
	if (name === 'style') {
		const style =
			rule.styles === true
				? sanitizeStyleAttributeAllowAll(value)
				: sanitizeStyleAttribute(value, rule.styles ?? {});
		return style || null;
	}
	return null;
}

export function registerGhsUpcast(editor: import('@editor-clone/core').Editor, config: GhsConfig): void {
	for (const rule of config.allow ?? []) {
		editor.conversion.upcast.onElement(
			rule.name,
			({ element, consumable }) => {
				if (shouldDeferToImageFeature(editor, element)) return null;
				if (shouldDeferToKnownBlockFeature(editor, element)) return null;
				if (!isGhsElementAllowed(element.name, config)) return null;
				const allowRule = findGhsAllowRule(element.name, config);
				if (!viewElementSatisfiesAllowRule(element, allowRule)) return null;
				if (!consumable.consume(element, 'name')) return null;
				return {
					name: HTML_OBJECT_MODEL,
					attributes: {
						[HTML_CONTENT_ATTRIBUTE]: sanitizeGhsAllowedHtml(
							serializeViewElementOuterHtml(element),
							allowRule,
							config,
						),
					},
					children: [],
				};
			},
			priorities.high,
		);
	}
}

function readAllowedKnownElementAttributes(
	element: view.ViewElement,
	rule: GhsAllowRule | null,
): Record<string, string> {
	const domElement = createDomElementForKnownAttributes(element);
	if (!domElement) return readAllowedKnownElementAttributesFallback(element, rule);
	consumeAllowedAttributes(domElement, rule);
	return Object.fromEntries([...domElement.attributes].map(attribute => [attribute.name, attribute.value]));
}

function createDomElementForKnownAttributes(element: view.ViewElement): Element | null {
	if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
	const domElement = document.createElement(element.name);
	for (const [name, value] of element.getAttributes()) {
		if (!isSafeHtmlAttributeName(name)) continue;
		domElement.setAttribute(name, value);
	}
	return domElement;
}

function readAllowedKnownElementAttributesFallback(
	element: view.ViewElement,
	rule: GhsAllowRule | null,
): Record<string, string> {
	const attributes: Record<string, string> = {};
	const policy = normalizeAttributePolicy(rule?.attributes);
	const allowAllClasses = rule?.classes === true;
	const allowAllStyles = rule?.styles === true;
	const allowedClasses = new Set(rule?.classes === true ? [] : (rule?.classes ?? []));
	const allowedStyles: Exclude<NonNullable<GhsAllowRule['styles']>, true> = rule?.styles === true
		? {}
		: (rule?.styles ?? {});

	for (const [name, value] of element.getAttributes()) {
		const lowerName = name.toLowerCase();
		if (lowerName.startsWith('on')) continue;
		if (lowerName === 'class') {
			const classes = value
				.split(/\s+/)
				.filter(className => className && (allowAllClasses || allowedClasses.has(className)));
			if (classes.length > 0) attributes[name] = classes.join(' ');
			continue;
		}
		if (lowerName === 'style') {
			const style = allowAllStyles
				? sanitizeStyleAttributeAllowAll(value)
				: sanitizeStyleAttribute(value, allowedStyles);
			if (style) attributes[name] = style;
			continue;
		}
		if (!isAttributeAllowedByPolicy(name, value, policy)) continue;
		if (SAFE_URL_ATTRIBUTE_RE.test(lowerName) && DANGEROUS_PROTOCOL_RE.test(value)) continue;
		attributes[name] = value;
	}
	return attributes;
}

function normalizeKnownElementAttributes(value: unknown): Record<string, string> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const result: Record<string, string> = {};
	for (const [key, attributeValue] of Object.entries(value)) {
		if (!key || attributeValue == null) continue;
		result[key] = String(attributeValue);
	}
	return result;
}

function writeKnownElementAttributes(
	writer: conversion.DowncastConversionApi['writer'],
	viewElement: view.ViewElement,
	oldAttributes: Readonly<Record<string, string>>,
	newAttributes: Readonly<Record<string, string>>,
): void {
	for (const key of Object.keys(oldAttributes)) {
		if (key in newAttributes) continue;
		writer.removeAttribute(viewElement, key);
	}
	for (const [key, value] of Object.entries(newAttributes)) {
		writer.setAttribute(viewElement, key, value);
	}
}

function shouldDeferToImageFeature(editor: import('@editor-clone/core').Editor, element: view.ViewElement): boolean {
	if (!editor.model.schema.isRegistered('image') && !editor.model.schema.isRegistered('imageInline')) return false;
	if (element.name === 'img') return true;
	if ((element.name === 'figure' || element.name === 'picture') && findDescendantViewElement(element, 'img'))
		return true;
	return false;
}

function shouldDeferToKnownBlockFeature(editor: import('@editor-clone/core').Editor, element: view.ViewElement): boolean {
	const modelName = KNOWN_BLOCK_VIEW_TO_MODEL[element.name];
	return Boolean(modelName && editor.model.schema.isRegistered(modelName) && !viewElementHasElementChildren(element));
}

function findDescendantViewElement(parent: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of parent.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const nested = findDescendantViewElement(child, name);
		if (nested) return nested;
	}
	return null;
}

function viewElementHasElementChildren(parent: view.ViewElement): boolean {
	for (const child of parent.getChildren()) {
		if (child instanceof view.ViewElement) return true;
	}
	return false;
}

export function registerGhsDataDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onInsert(
		HTML_OBJECT_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== HTML_OBJECT_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const html = data.item.getAttribute(HTML_CONTENT_ATTRIBUTE);
			if (typeof html !== 'string' || html.length === 0) return;
			const viewDoc = api.writer.document;
			if (!viewDoc) return;
			const raw = createRawViewElementFromHtml(html, viewDoc);
			api.mapper.bindElements(data.item, raw);
		},
		priorities.high,
	);
}

export function registerGhsEditingDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onInsert(
		HTML_OBJECT_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== HTML_OBJECT_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const html = data.item.getAttribute(HTML_CONTENT_ATTRIBUTE);
			if (typeof html !== 'string' || html.length === 0) return;
			const viewDoc = api.writer.document;
			if (!viewDoc) return;
			const raw = createRawViewElementFromHtml(html, viewDoc);
			neutralizeRawFormSubmission(raw);
			const editingView = createGhsEditingView(raw, api.writer);
			api.writer.setAttribute(editingView, 'class', 'editor-ghs-object');
			api.writer.setAttribute(editingView, 'data-editor-clone-ghs', 'true');
			api.writer.setAttribute(editingView, 'contenteditable', 'false');
			api.mapper.bindElements(data.item, editingView);
		},
		priorities.high,
	);
}

function createGhsEditingView(
	raw: view.RawElement,
	writer: conversion.DowncastConversionApi['writer'],
): view.ViewElement {
	if (raw.name !== 'iframe') return raw;
	const domValue = (raw as view.RawElement & { readonly _domValue: Node | null })._domValue;
	if (!(domValue instanceof Element)) return raw;

	// Raw elements own a host element in the editing DOM. Using an iframe raw
	// node as its own payload would therefore produce `<iframe><iframe>…`.
	// An iframe has no editable children, so render it as one UI element while
	// keeping the verbatim RawElement for the data downcast.
	const iframe = writer.createUIElement('iframe');
	for (const attribute of Array.from(domValue.attributes)) {
		writer.setAttribute(iframe, attribute.name, attribute.value);
	}
	return iframe;
}

export { readGhsConfig };

const DANGEROUS_PROTOCOL_RE = /^\s*(?:javascript|vbscript|data:text\/html)\s*:/i;
const SAFE_URL_ATTRIBUTE_RE = /^(?:href|src|poster|cite|action|formaction|xlink:href)$/i;
const SAFE_HTML_ATTRIBUTE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.:-]*$/u;
const SYNTHETIC_XMLNS_URI_PREFIX = 'urn:editor-clone-ghs-prefix:';

function isSafeHtmlAttributeName(name: string): boolean {
	return SAFE_HTML_ATTRIBUTE_NAME_RE.test(name);
}

/**
 * Applies the GHS allow rule to preserved raw HTML.
 *
 * The element name allow-list decides whether an unknown element may round-trip
 * at all. This sanitizer then enforces the narrower attribute/class/style allow
 * lists and strips active content even when an integrator accidentally allows a
 * broad element. That keeps GHS useful without turning it into a script/event
 * handler preservation channel.
 */
export function sanitizeGhsAllowedHtml(html: string, rule: GhsAllowRule | null, config?: GhsConfig | null): string {
	if (typeof globalThis.DOMParser !== 'function') {
		return sanitizeGhsAllowedHtmlFallback(html, rule, config ?? null);
	}

	const selfClosingRootName = readSelfClosingRootName(html);
	const parser = new globalThis.DOMParser();
	const document = parser.parseFromString(html, 'text/html');
	let root = document.body.firstElementChild;
	if (!root) return '';
	const xmlRoot = shouldUseTemplateShapePreservingXmlParse(html, root)
		? parseShapePreservingXmlRoot(parser, html)
		: shouldUseShapePreservingXmlParse(html, root, config ?? null)
			? parseShapePreservingXmlRoot(parser, html)
			: null;
	let usedShapePreservingRoot = false;
	if (xmlRoot) {
		root = xmlRoot;
		usedShapePreservingRoot = true;
	}
	unwrapOfficeSmartTagElements(root, html);
	if (isActiveContentElement(root) && !isActiveContentElementPreservationAllowed(root, rule, config ?? null))
		return '';

	sanitizeElementTree(root, rule, config ?? null);
	if (selfClosingRootName && root.tagName.toLowerCase() === selfClosingRootName && root.childNodes.length === 0) {
		return serializeDomSelfClosingElement(root);
	}
	return root.tagName.toLowerCase() === 'template' || usedShapePreservingRoot
		? serializeDomElementOuterHtml(root)
		: root.outerHTML;
}

/**
 * Office emits `o:smarttagtype` wrappers around ordinary text. Browsers
 * normalize that namespaced element to `smarttagtype` during HTML parsing, so
 * recognize it from the original source and preserve only its children.
 */
function unwrapOfficeSmartTagElements(root: Element, sourceHtml: string): void {
	if (!/<\s*(?:o:)?smarttagtype\b/i.test(sourceHtml)) return;
	const candidates = [root, ...root.querySelectorAll('*')].filter(
		element => element.tagName.toLowerCase() === 'smarttagtype',
	);
	for (const element of candidates) {
		const parent = element.parentNode;
		if (!parent) continue;
		while (element.firstChild) parent.insertBefore(element.firstChild, element);
		parent.removeChild(element);
	}
}

function shouldUseTemplateShapePreservingXmlParse(html: string, htmlRoot: Element): boolean {
	return htmlRoot.tagName.toLowerCase() === 'template' && hasNonEmptyTemplateContent(html);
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

function shouldUseShapePreservingXmlParse(html: string, htmlRoot: Element, config: GhsConfig | null): boolean {
	if (!config) return false;
	if (readSelfClosingRootName(html)) return true;
	const originalTags = extractStartTagNames(html).filter(tag => isGhsElementAllowed(tag, config));
	if (originalTags.length === 0) return false;
	const parsedTags = new Set(extractStartTagNames(htmlRoot.outerHTML));
	return originalTags.some(tag => !parsedTags.has(tag));
}

function readSelfClosingRootName(html: string): string | null {
	const match = /^\s*<\s*([a-zA-Z][\w:-]*)\b(?:\s+[^<>]*?)?\/\s*>\s*$/u.exec(html);
	return match?.[1]?.toLowerCase() ?? null;
}

function extractStartTagNames(html: string): string[] {
	const names: string[] = [];
	const tagRe = /<\s*([a-zA-Z][\w:-]*)\b(?![^>]*\/>)/g;
	for (const match of html.matchAll(tagRe)) {
		names.push((match[1] ?? '').toLowerCase());
	}
	return names;
}

function hasNonEmptyTemplateContent(html: string): boolean {
	return /<\s*template\b[^>]*>[\s\S]*\S[\s\S]*<\s*\/\s*template\s*>/i.test(html);
}

function serializeDomElementOuterHtml(element: Element): string {
	const tag = element.tagName.toLowerCase();
	const attributes = [...element.attributes]
		.filter(attribute => !isSyntheticNamespaceDeclaration(attribute))
		.map(attribute => `${attribute.name}="${escapeDomAttribute(attribute.value)}"`)
		.join(' ');
	const attrPart = attributes.length > 0 ? ` ${attributes}` : '';
	return `<${tag}${attrPart}>${serializeDomChildNodes(element)}</${tag}>`;
}

function serializeDomSelfClosingElement(element: Element): string {
	const tag = element.tagName.toLowerCase();
	const attributes = [...element.attributes]
		.filter(attribute => !isSyntheticNamespaceDeclaration(attribute))
		.map(attribute => `${attribute.name}="${escapeDomAttribute(attribute.value)}"`)
		.join(' ');
	const attrPart = attributes.length > 0 ? ` ${attributes}` : '';
	return `<${tag}${attrPart} />`;
}

function serializeDomChildNodes(node: Element): string {
	const childNodes = node.childNodes;
	const parts: string[] = [];
	for (let i = 0; i < childNodes.length; i++) {
		parts.push(serializeDomNode(childNodes[i]!));
	}
	return parts.join('');
}

function serializeDomNode(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) {
		return escapeDomText(node.textContent ?? '');
	}
	if (node.nodeType === Node.ELEMENT_NODE) {
		return serializeDomElementOuterHtml(node as Element);
	}
	return '';
}

function escapeDomText(text: string): string {
	return text.replace(/[&<>\u00A0]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\u00A0': '&nbsp;' })[ch]!);
}

function escapeDomAttribute(value: string): string {
	return value.replace(/[&"<]/g, ch => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[ch]!);
}

function addSyntheticNamespaceDeclarations(html: string): string {
	const prefixes = extractTagPrefixes(html).filter(prefix => !hasExplicitNamespaceDeclaration(html, prefix));
	if (prefixes.length === 0) return html;

	const declarations = prefixes.map(prefix => ` xmlns:${prefix}="${SYNTHETIC_XMLNS_URI_PREFIX}${prefix}"`).join('');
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

function isSyntheticNamespaceDeclaration(attribute: Attr): boolean {
	return attribute.name.toLowerCase().startsWith('xmlns:') && attribute.value.startsWith(SYNTHETIC_XMLNS_URI_PREFIX);
}

const OBJECT_CONTENT_ELEMENTS = new Set(['audio', 'video', 'picture', 'object']);

function sanitizeElementTree(root: Element, rule: GhsAllowRule | null, config: GhsConfig | null): void {
	const allowStyleElements = isExplicitStyleElementAllowed(config) || isStyleRule(rule);
	const blockedSelector = allowStyleElements
		? 'script,object,embed,meta,link'
		: 'script,style,object,embed,meta,link';
	for (const element of [...root.querySelectorAll(blockedSelector)]) {
		element.remove();
	}
	for (const element of [...root.querySelectorAll('iframe')]) {
		if (!isIframeElementPreservationAllowed(element, ruleForElement(element, root, rule, config), config)) {
			element.remove();
		}
	}
	if (config) {
		filterAllowedObjectContent(root, config);
	}
	for (const element of [root, ...root.querySelectorAll('*')]) {
		if (element.tagName.toLowerCase() === 'style') {
			if (!isStyleElementPreservationAllowed(element, ruleForElement(element, root, rule, config), config)) {
				element.remove();
				continue;
			}
			const css = sanitizeStyleElementCss(element.textContent ?? '');
			if (!css.trim()) {
				element.remove();
				continue;
			}
			element.textContent = css;
		}
		const elementRule =
			element === root ? rule : config ? findGhsAllowRule(element.tagName.toLowerCase(), config) : null;
		sanitizeElementAttributes(element, elementRule);
	}
}

function isActiveContentElement(element: Element): boolean {
	return /^(?:script|style|iframe|object|embed|meta|link)$/i.test(element.tagName);
}

function isActiveContentElementPreservationAllowed(
	element: Element,
	rule: GhsAllowRule | null,
	config: GhsConfig | null,
): boolean {
	return (
		isStyleElementPreservationAllowed(element, rule, config) ||
		isIframeElementPreservationAllowed(element, rule, config)
	);
}

function isIframeElementPreservationAllowed(
	element: Element,
	rule: GhsAllowRule | null,
	config: GhsConfig | null,
): boolean {
	if (element.tagName.toLowerCase() !== 'iframe') return false;
	if (rule && ghsAllowRuleNameMatches(rule, 'iframe')) return true;
	return Boolean(config && findGhsAllowRule('iframe', config));
}

function ghsAllowRuleNameMatches(rule: GhsAllowRule, viewName: string): boolean {
	if (typeof rule.name === 'string') return rule.name.toLowerCase() === viewName;
	rule.name.lastIndex = 0;
	return rule.name.test(viewName);
}

function ruleForElement(
	element: Element,
	root: Element,
	rootRule: GhsAllowRule | null,
	config: GhsConfig | null,
): GhsAllowRule | null {
	return element === root ? rootRule : config ? findGhsAllowRule(element.tagName.toLowerCase(), config) : null;
}

export function isExplicitStyleElementAllowed(config: GhsConfig | null | undefined): boolean {
	return Boolean((config?.allow ?? []).some(isStyleRule)) && !Boolean((config?.disallow ?? []).some(isStyleRule));
}

export function isExplicitIframeElementAllowed(config: GhsConfig | null | undefined): boolean {
	return Boolean(config && findGhsAllowRule('iframe', config));
}

export function isExplicitFormElementAllowed(config: GhsConfig | null | undefined): boolean {
	return Boolean(config && findGhsAllowRule('form', config));
}

function neutralizeRawFormSubmission(raw: view.RawElement): void {
	const value = (raw as view.RawElement & { readonly _domValue: Node | null })._domValue;
	if (!(value instanceof Element)) return;
	const forms = value.tagName.toLowerCase() === 'form' ? [value] : [...value.querySelectorAll('form')];
	for (const form of forms) {
		form.addEventListener('submit', event => event.preventDefault());
	}
}

function isStyleElementPreservationAllowed(
	element: Element,
	rule: GhsAllowRule | null,
	config: GhsConfig | null,
): boolean {
	return element.tagName.toLowerCase() === 'style' && (isStyleRule(rule) || isExplicitStyleElementAllowed(config));
}

function isStyleRule(rule: GhsAllowRule | null | undefined): boolean {
	return typeof rule?.name === 'string' && rule.name.toLowerCase() === 'style';
}

function filterAllowedObjectContent(root: Element, config: GhsConfig): void {
	for (const objectRoot of [root, ...root.querySelectorAll([...OBJECT_CONTENT_ELEMENTS].join(','))]) {
		if (!OBJECT_CONTENT_ELEMENTS.has(objectRoot.tagName.toLowerCase())) continue;
		filterAllowedDescendants(objectRoot, config);
	}
}

function filterAllowedDescendants(container: Element, config: GhsConfig): void {
	for (const child of [...container.children]) {
		const name = child.tagName.toLowerCase();
		if (!isGhsElementAllowed(name, config)) {
			child.remove();
			continue;
		}
		filterAllowedDescendants(child, config);
	}
}

/** Public attribute allow-list consumer for third-party GHS feature integrations. */
export function consumeAllowedAttributes(element: Element, rule: GhsAllowRule | null): void {
	sanitizeElementAttributes(element, rule);
}

function sanitizeElementAttributes(element: Element, rule: GhsAllowRule | null): void {
	const attributePolicy = normalizeAttributePolicy(rule?.attributes);
	const allowAllClasses = rule?.classes === true;
	const allowAllStyles = rule?.styles === true;
	const allowedClasses = new Set(rule?.classes === true ? [] : (rule?.classes ?? []));
	const allowedStyles: Exclude<NonNullable<GhsAllowRule['styles']>, true> = rule?.styles === true
		? {}
		: (rule?.styles ?? {});
	const hasAttributeAllowList =
		attributePolicy.allowAll ||
		attributePolicy.names.size > 0 ||
		Object.keys(attributePolicy.valueMatchers).length > 0;
	const hasClassAllowList = allowAllClasses || allowedClasses.size > 0;
	const hasStyleAllowList = allowAllStyles || Object.keys(allowedStyles).length > 0;

	for (const attribute of [...element.attributes]) {
		const name = attribute.name;
		const lowerName = name.toLowerCase();
		const value = attribute.value;

		if (!isSafeHtmlAttributeName(name)) {
			element.removeAttributeNode(attribute);
			continue;
		}

		if (lowerName.startsWith('on')) {
			element.removeAttribute(name);
			continue;
		}

		if (element.tagName.toLowerCase() === 'iframe' && lowerName === 'srcdoc') {
			element.removeAttribute(name);
			continue;
		}

		if (lowerName === 'style') {
			if (!hasStyleAllowList) {
				element.removeAttribute(name);
				continue;
			}
			const style = allowAllStyles
				? sanitizeStyleAttributeAllowAll(value)
				: sanitizeStyleAttribute(value, allowedStyles);
			if (style) element.setAttribute('style', style);
			else element.removeAttribute(name);
			continue;
		}

		if (lowerName === 'class') {
			if (!hasClassAllowList) {
				element.removeAttribute(name);
				continue;
			}
			const classes = value
				.split(/\s+/)
				.filter(className => className && (allowAllClasses || allowedClasses.has(className)));
			if (classes.length > 0) element.setAttribute('class', classes.join(' '));
			else element.removeAttribute(name);
			continue;
		}

		if (!hasAttributeAllowList || !isAttributeAllowedByPolicy(name, value, attributePolicy)) {
			element.removeAttribute(name);
			continue;
		}

		if (SAFE_URL_ATTRIBUTE_RE.test(lowerName) && DANGEROUS_PROTOCOL_RE.test(value)) {
			element.removeAttribute(name);
		}
	}
}

interface NormalizedAttributePolicy {
	readonly allowAll: boolean;
	readonly names: ReadonlySet<string>;
	readonly valueMatchers: Readonly<Record<string, GhsAttributeValueMatcher>>;
}

function normalizeAttributePolicy(attributes: GhsAllowRule['attributes']): NormalizedAttributePolicy {
	if (attributes === true) {
		return { allowAll: true, names: new Set(), valueMatchers: {} };
	}
	if (Array.isArray(attributes)) {
		return { allowAll: false, names: new Set(attributes), valueMatchers: {} };
	}
	if (attributes && typeof attributes === 'object') {
		return {
			allowAll: false,
			names: new Set(),
			valueMatchers: attributes as Readonly<Record<string, GhsAttributeValueMatcher>>,
		};
	}
	return { allowAll: false, names: new Set(), valueMatchers: {} };
}

function isAttributeAllowedByPolicy(name: string, value: string, policy: NormalizedAttributePolicy): boolean {
	if (policy.allowAll || policy.names.has(name) || policy.names.has(name.toLowerCase())) return true;
	const matcher = policy.valueMatchers[name] ?? policy.valueMatchers[name.toLowerCase()];
	if (matcher === undefined) return false;
	return attributeValueMatches(value, matcher);
}

function attributeValueMatches(value: string, matcher: GhsAttributeValueMatcher): boolean {
	if (matcher === true) return true;
	if (typeof matcher === 'string') return value === matcher;
	if (matcher instanceof RegExp) {
		matcher.lastIndex = 0;
		return matcher.test(value);
	}
	if (Array.isArray(matcher)) return matcher.includes(value);
	return false;
}

function viewElementSatisfiesAllowRule(element: view.ViewElement, rule: GhsAllowRule | null): boolean {
	if (!rule) return false;

	if (Array.isArray(rule.classes) && rule.classes.length > 0) {
		const classNames = new Set(
			String(element.getAttribute('class') ?? '')
				.split(/\s+/)
				.filter(Boolean),
		);
		if (!rule.classes.some(className => classNames.has(className))) return false;
	}

	if (Array.isArray(rule.attributes) && rule.attributes.length > 0) {
		if (!rule.attributes.some(name => element.getAttribute(name) !== undefined)) return false;
	} else if (rule.attributes && rule.attributes !== true) {
		const entries = Object.entries(rule.attributes);
		if (
			entries.length > 0 &&
			!entries.some(([name, matcher]) => {
				const value = element.getAttribute(name) ?? element.getAttribute(name.toLowerCase());
				return typeof value === 'string' && attributeValueMatches(value, matcher);
			})
		) {
			return false;
		}
	}

	if (rule.styles && rule.styles !== true && Object.keys(rule.styles).length > 0) {
		const style = element.getAttribute('style') ?? '';
		if (!sanitizeStyleAttribute(style, rule.styles)) return false;
	}

	return true;
}

function sanitizeStyleAttribute(
	style: string,
	allowedStyles: Exclude<NonNullable<GhsAllowRule['styles']>, true>,
): string {
	const parts: string[] = [];
	for (const declaration of splitCssDeclarations(style)) {
		const [rawName, ...rawValueParts] = declaration.split(':');
		const name = rawName?.trim().toLowerCase();
		const value = rawValueParts.join(':').trim();
		if (!name || !value || isUnsafeCssValue(value)) continue;
		const allowed = allowedStyles[name];
		if (allowed === true || allowed === value) {
			parts.push(`${name}: ${value}`);
		}
	}
	return parts.join('; ');
}

function sanitizeStyleAttributeAllowAll(style: string): string {
	const parts: string[] = [];
	for (const declaration of splitCssDeclarations(style)) {
		const [rawName, ...rawValueParts] = declaration.split(':');
		const name = rawName?.trim().toLowerCase();
		const value = rawValueParts.join(':').trim();
		if (!name || !value || isUnsafeCssValue(value)) continue;
		parts.push(`${name}: ${value}`);
	}
	return parts.join('; ');
}

function splitCssDeclarations(style: string): string[] {
	const declarations: string[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let depth = 0;
	for (let i = 0; i < style.length; i++) {
		const char = style[i]!;
		if (quote) {
			current += char;
			if (char === quote && style[i - 1] !== '\\') quote = null;
			continue;
		}
		if (char === '"' || char === "'") {
			quote = char;
			current += char;
			continue;
		}
		if (char === '(') depth++;
		else if (char === ')' && depth > 0) depth--;
		if (char === ';' && depth === 0 && !isDataUriMetadataSeparator(current)) {
			declarations.push(current);
			current = '';
			continue;
		}
		current += char;
	}
	if (current) declarations.push(current);
	return declarations;
}

function isDataUriMetadataSeparator(declarationPrefix: string): boolean {
	const separator = declarationPrefix.indexOf(':');
	if (separator < 0) return false;
	const value = declarationPrefix
		.slice(separator + 1)
		.trimStart()
		.toLowerCase();
	const dataIndex = value.lastIndexOf('data:');
	if (dataIndex < 0) return false;
	return !value.slice(dataIndex).includes(',');
}

function sanitizeStyleElementCss(css: string): string {
	return stripCssComments(css)
		.replace(/<\/style\b[\s\S]*?>/gi, '')
		.replace(/@import\b[^;]*(?:;|$)/gi, '')
		.replace(/expression\s*\([^)]*\)/gi, '')
		.replace(/url\s*\(\s*(['"]?)\s*(?:javascript|vbscript|data:text\/html)\s*:[\s\S]*?\1\s*\)/gi, '');
}

function sanitizeGhsAllowedHtmlFallback(html: string, rule: GhsAllowRule | null, config: GhsConfig | null): string {
	if (isStyleRule(rule) || isExplicitStyleElementAllowed(config)) {
		const style = /^\s*<style\b[^>]*>([\s\S]*?)<\/style\s*>\s*$/i.exec(html);
		if (style) {
			const css = sanitizeStyleElementCss(style[1] ?? '');
			return css.trim() ? `<style>${css}</style>` : '';
		}
	}
	const blockedActiveContentElements = isIframePreservationAllowedForFallback(rule, config)
		? 'style|object|embed|meta|link'
		: 'style|iframe|object|embed|meta|link';
	return html
		.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
		.replace(/<script\b[^>]*\/?>/gi, '')
		.replace(
			new RegExp(
				`<(?:${blockedActiveContentElements})\\b[^>]*>[\\s\\S]*?<\\/(?:${blockedActiveContentElements})\\s*>`,
				'gi',
			),
			'',
		)
		.replace(new RegExp(`<(?:${blockedActiveContentElements})\\b[^>]*\\/?>`, 'gi'), '')
		.replace(/\s+on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
		.replace(/\s+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
		.replace(
			/\s+(?:href|src|poster|cite|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)\s*:[\s\S]*?\1/gi,
			'',
		);
}

function isIframePreservationAllowedForFallback(rule: GhsAllowRule | null, config: GhsConfig | null): boolean {
	if (rule && ghsAllowRuleNameMatches(rule, 'iframe')) return true;
	return Boolean(config && findGhsAllowRule('iframe', config));
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
