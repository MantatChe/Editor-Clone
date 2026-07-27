// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import {
	LINK_HREF,
	computeLinkRuntimeAttributes,
	normalizeLinkHref,
	type LinkDecoratorSet,
} from '@editor-clone/link';
import { isUnsafeCssValue, priorities } from '@editor-clone/utils';
import { IMAGE_BLOCK, IMAGE_INLINE, IMAGE_LINK_ATTRIBUTES } from '../constants.js';
import { readImageSourceAttributes as readImageAttrsFromView } from '../imageconversion.js';
import { findBlockImageImg, findLinkElementInFigure } from './imagelinkutils.js';
import { readImageLinkHrefFromFigure } from './imagelinkread.js';

const IMAGE_WIDTH = 'width';
const IMAGE_HEIGHT = 'height';
const IMAGE_STYLE = 'imageStyle';

const DEFAULT_STYLE_CLASS_TO_NAME: Readonly<Record<string, string>> = {
	'image-style-full': 'full',
	'image-style-side': 'side',
	'image-style-align-left': 'alignLeft',
	'image-style-align-center': 'alignCenter',
	'image-style-align-right': 'alignRight',
};

function hasFigcaption(element: view.ViewElement): boolean {
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewElement && child.name === 'figcaption') return true;
	}
	return false;
}

function normalizeImageWidth(value: unknown): string | null {
	return normalizeImageSize(value);
}

function normalizeImageHeight(value: unknown): string | null {
	return normalizeImageSize(value);
}

function normalizeImageSize(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (/^\d+(\.\d+)?%$/.test(trimmed)) return trimmed;
	if (/^\d+(\.\d+)?px$/.test(trimmed)) return trimmed;
	return null;
}

function normalizeCssImageSize(value: string): string | null {
	return normalizeImageSize(value) ?? (/^\d+(\.\d+)?$/.test(value) ? `${value}px` : null);
}

function readImageWidthFromViewElement(element: view.ViewElement): string | null {
	const preservedStyleWidth = element.getAttribute('data-editor-clone-style-width');
	if (typeof preservedStyleWidth === 'string') {
		const normalized = normalizeImageWidth(preservedStyleWidth.trim());
		if (normalized) return normalized;
	}
	const style = element.getAttribute('style');
	if (typeof style === 'string') {
		const match = style.match(/(?:^|;)\s*width\s*:\s*([^;]+)/i);
		if (match?.[1]) {
			const normalized = normalizeCssImageSize(match[1].trim());
			if (normalized) return normalized;
		}
	}
	const widthAttr = element.getAttribute('width');
	if (typeof widthAttr === 'string') {
		const normalized = normalizeImageWidth(widthAttr.trim());
		if (normalized) return normalized;
	}
	return null;
}

function readImageHeightFromViewElement(element: view.ViewElement): string | null {
	const preservedStyleHeight = element.getAttribute('data-editor-clone-style-height');
	if (typeof preservedStyleHeight === 'string') {
		const normalized = normalizeImageHeight(preservedStyleHeight.trim());
		if (normalized) return normalized;
	}
	const style = element.getAttribute('style');
	if (typeof style === 'string') {
		const match = style.match(/(?:^|;)\s*height\s*:\s*([^;]+)/i);
		if (match?.[1]) {
			const normalized = normalizeCssImageSize(match[1].trim());
			if (normalized) return normalized;
		}
	}
	const heightAttr = element.getAttribute('height');
	if (typeof heightAttr === 'string') {
		const normalized = normalizeImageHeight(heightAttr.trim());
		if (normalized) return normalized;
	}
	return null;
}

function readStyleNameFromFigure(figure: view.ViewElement, editor: Editor): string | null {
	const raw = editor.config.get('image.styles');
	if (Array.isArray(raw)) {
		const classes = new Set(normalizeClassList(figure.getAttribute('class')));
		for (const item of raw) {
			if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
			const record = item as { name?: unknown; className?: unknown; class?: unknown };
			const className =
				typeof record.className === 'string'
					? record.className.trim()
					: typeof record.class === 'string'
						? record.class.trim()
						: '';
			const name = typeof record.name === 'string' ? record.name.trim() : '';
			if (className && name && classes.has(className)) return name;
		}
	}
	const classes = normalizeClassList(figure.getAttribute('class'));
	for (const className of classes) {
		const name = DEFAULT_STYLE_CLASS_TO_NAME[className];
		if (name) return name;
	}
	return null;
}

function normalizeClassList(value: unknown): string[] {
	return typeof value === 'string'
		? value
				.split(/\s+/)
				.map(token => token.trim())
				.filter(Boolean)
		: [];
}

function readOptionalBlockImageAttributes(
	editor: Editor,
	figure: view.ViewElement,
	img: view.ViewElement,
	base: Record<string, unknown>,
	decorators: LinkDecoratorSet,
): Record<string, unknown> {
	const attrs = { ...base };
	const schema = editor.model.schema;
	if (schema.checkAttribute(IMAGE_BLOCK, IMAGE_WIDTH)) {
		const width = readImageWidthFromViewElement(figure) ?? readImageWidthFromViewElement(img);
		if (width) attrs[IMAGE_WIDTH] = width;
	}
	if (schema.checkAttribute(IMAGE_BLOCK, IMAGE_HEIGHT)) {
		const height = readImageHeightFromViewElement(img);
		if (height) attrs[IMAGE_HEIGHT] = height;
	}
	if (schema.checkAttribute(IMAGE_BLOCK, IMAGE_STYLE)) {
		const styleName = readStyleNameFromFigure(figure, editor);
		if (styleName) attrs[IMAGE_STYLE] = styleName;
	}
	if (schema.checkAttribute(IMAGE_BLOCK, LINK_HREF)) {
		const link = findLinkElementInFigure(figure);
		const href = readImageLinkHrefFromFigure(figure);
		if (href) {
			attrs[LINK_HREF] = href;
			if (link && schema.checkAttribute(IMAGE_BLOCK, IMAGE_LINK_ATTRIBUTES)) {
				const linkAttributes = readAllowedImageLinkAttributes(editor, link);
				if (Object.keys(linkAttributes).length > 0) attrs[IMAGE_LINK_ATTRIBUTES] = linkAttributes;
			}
			if (link) Object.assign(attrs, readManualDecoratorAttributes(link, decorators, IMAGE_BLOCK, editor));
		}
	}
	return attrs;
}

function readOptionalSingleImageAnchorAttributes(
	editor: Editor,
	link: view.ViewElement,
	modelName: typeof IMAGE_BLOCK | typeof IMAGE_INLINE,
): Record<string, unknown> {
	if (!editor.model.schema.checkAttribute(modelName, IMAGE_LINK_ATTRIBUTES)) return {};
	const linkAttributes = readAllowedImageLinkAttributes(editor, link);
	return Object.keys(linkAttributes).length > 0 ? { [IMAGE_LINK_ATTRIBUTES]: linkAttributes } : {};
}

function readOptionalSingleImageResizeAttributes(
	editor: Editor,
	img: view.ViewElement,
	modelName: typeof IMAGE_BLOCK | typeof IMAGE_INLINE,
): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	if (editor.model.schema.checkAttribute(modelName, IMAGE_WIDTH)) {
		const width = readImageWidthFromViewElement(img);
		if (width) attrs[IMAGE_WIDTH] = width;
	}
	if (editor.model.schema.checkAttribute(modelName, IMAGE_HEIGHT)) {
		const height = readImageHeightFromViewElement(img);
		if (height) attrs[IMAGE_HEIGHT] = height;
	}
	return attrs;
}

/** Upcasts linked block figures before other image feature handlers at equal priority. */
export function registerImageLinkUpcast(editor: Editor, decorators: LinkDecoratorSet): void {
	editor.conversion.upcast.onElement(
		'a',
		({ element, consumable }) => {
			const href = normalizeLinkHref(element.getAttribute('href'));
			if (!href || !isSingleImageAnchor(element)) return null;
			const img = findFirstViewElement(element, 'img');
			if (!img) return null;
			const modelName = shouldUpcastSingleImageAnchorAsBlock(element) ? IMAGE_BLOCK : IMAGE_INLINE;
			const base = withSchemaAllowedImageClass(editor, modelName, img, readImageAttrsFromView(img));
			if (!base) return null;
			if (!consumable.consume(element, 'name')) return null;
			consumable.consume(img, 'name');
			return {
				name: modelName,
				attributes: {
					...base,
					...readOptionalSingleImageResizeAttributes(editor, img, modelName),
					[LINK_HREF]: href,
					...readOptionalSingleImageAnchorAttributes(editor, element, modelName),
					...readManualDecoratorAttributes(element, decorators, modelName, editor),
				},
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'figure',
		({ element, consumable }) => {
			if (hasFigcaption(element)) return null;
			const img = findBlockImageImg(element);
			if (!img) return null;
			const base = withSchemaAllowedImageClass(editor, IMAGE_BLOCK, img, readImageAttrsFromView(img));
			if (!base) return null;
			if (!consumable.consume(element, 'name')) return null;
			consumable.consume(img, 'name');
			const link = findLinkElementInFigure(element);
			if (link) consumable.consume(link, 'name');
			return {
				name: IMAGE_BLOCK,
				attributes: readOptionalBlockImageAttributes(editor, element, img, base, decorators),
			};
		},
		priorities.highest,
	);
}

function withSchemaAllowedImageClass(
	editor: Editor,
	modelName: typeof IMAGE_BLOCK | typeof IMAGE_INLINE,
	img: view.ViewElement,
	attrs: Record<string, unknown> | null,
): Record<string, unknown> | null {
	if (!attrs) return null;
	if (!editor.model.schema.checkAttribute(modelName, 'class')) return attrs;
	const className = normalizeCustomImageClass(img.getAttribute('class'));
	return className ? { ...attrs, class: className } : attrs;
}

function normalizeCustomImageClass(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const classes = value
		.trim()
		.split(/\s+/)
		.filter(token => /^[A-Za-z0-9_-][A-Za-z0-9_:-]*$/u.test(token));
	if (classes.length === 0) return null;
	return [...new Set(classes)].join(' ');
}

function shouldUpcastSingleImageAnchorAsBlock(element: view.ViewElement): boolean {
	const parent = element.parent;
	return !(parent instanceof view.ViewElement && parent.name === 'p');
}

export function registerImageLinkDowncast(
	dataDispatcher: conversion.DowncastDispatcher,
	editingDispatcher: conversion.DowncastDispatcher,
	decorators: LinkDecoratorSet,
): void {
	registerLinkDowncast(dataDispatcher, decorators);
	registerLinkDowncast(editingDispatcher, decorators);
}

function registerLinkDowncast(dispatcher: conversion.DowncastDispatcher, decorators: LinkDecoratorSet): void {
	dispatcher.onInsert(
		IMAGE_BLOCK,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_BLOCK) return;
			applyImageLinkToFigure(api, data.item, data.item.getAttribute(LINK_HREF), decorators);
		},
		priorities.normal,
	);

	dispatcher.onInsert(
		IMAGE_INLINE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== IMAGE_INLINE) return;
			applyImageLinkToInline(api, data.item, data.item.getAttribute(LINK_HREF), decorators);
		},
		priorities.normal,
	);

	dispatcher.onAttribute(
		LINK_HREF,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			if (data.item.name !== IMAGE_BLOCK && data.item.name !== IMAGE_INLINE) return;
			if (!api.consumable.consume(data.item, `attribute:${LINK_HREF}`)) return;
			if (data.item.name === IMAGE_BLOCK) {
				applyImageLinkToFigure(api, data.item, data.newValue, decorators);
			} else {
				applyImageLinkToInline(api, data.item, data.newValue, decorators);
			}
		},
		priorities.high,
	);

	for (const decorator of decorators.manual) {
		dispatcher.onAttribute(
			decorator.modelAttribute,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element)) return;
				if (data.item.name !== IMAGE_BLOCK && data.item.name !== IMAGE_INLINE) return;
				if (!api.consumable.consume(data.item, `attribute:${decorator.modelAttribute}`)) return;
				if (data.item.name === IMAGE_BLOCK) {
					applyImageLinkToFigure(api, data.item, data.item.getAttribute(LINK_HREF), decorators);
				} else {
					applyImageLinkToInline(api, data.item, data.item.getAttribute(LINK_HREF), decorators);
				}
			},
			priorities.high,
		);
	}
}

function applyImageLinkToFigure(
	api: conversion.DowncastConversionApi,
	item: model.Element,
	hrefValue: unknown,
	decorators: LinkDecoratorSet,
): void {
	const figure = api.mapper.toViewElement(item);
	if (!figure) return;
	const img = findBlockImageImg(figure);
	if (!img) return;

	const href = typeof hrefValue === 'string' ? normalizeLinkHref(hrefValue) : null;
	const existingLink = findLinkElementInFigure(figure);

	if (!href) {
		if (existingLink && img.parent === existingLink) {
			unwrapImgLink(api.writer, figure, existingLink, img);
		}
		return;
	}

	if (existingLink) {
		syncLinkAttributes(api.writer, existingLink, linkAttributesForImage(item, href, decorators));
		return;
	}

	if (img.parent === figure) {
		wrapChildInLink(api.writer, figure, img, linkAttributesForImage(item, href, decorators));
	}
}

function applyImageLinkToInline(
	api: conversion.DowncastConversionApi,
	item: model.Element,
	hrefValue: unknown,
	decorators: LinkDecoratorSet,
): void {
	const viewElement = api.mapper.toViewElement(item);
	if (!viewElement) return;
	const img = viewElement.name === 'img' ? viewElement : findFirstViewElement(viewElement, 'img');
	if (!img) return;

	const href = typeof hrefValue === 'string' ? normalizeLinkHref(hrefValue) : null;
	const existingLink = findInlineImageLink(viewElement, img);

	if (!href) {
		if (existingLink && img.parent === existingLink) {
			const parent = existingLink.parent;
			if (parent instanceof view.ViewElement) {
				unwrapChildLink(api.writer, parent, existingLink, img);
				if (viewElement === existingLink) {
					api.mapper.unbindModelElement(item);
					api.mapper.bindElements(item, img);
				}
			}
		}
		return;
	}

	if (existingLink) {
		syncLinkAttributes(api.writer, existingLink, linkAttributesForImage(item, href, decorators));
		return;
	}

	const parent = img.parent;
	if (parent instanceof view.ViewElement) {
		const link = wrapChildInLink(api.writer, parent, img, linkAttributesForImage(item, href, decorators));
		if (viewElement === img && link) {
			api.mapper.unbindModelElement(item);
			api.mapper.bindElements(item, link);
		}
		return;
	}

	if (viewElement === img) {
		const link = api.writer.createContainerElement('a', linkAttributesForImage(item, href, decorators));
		api.writer.append(link, img);
		api.mapper.unbindModelElement(item);
		api.mapper.bindElements(item, link);
	}
}

function wrapChildInLink(
	writer: view.DowncastWriter,
	parent: view.ViewElement,
	child: view.ViewElement,
	attrs: Record<string, string>,
): view.ViewElement | null {
	const link = writer.createContainerElement('a', attrs);
	const index = parent.getChildIndex(child);
	if (index === null) return null;
	writer.remove(child);
	writer.append(link, child);
	writer.insert(parent, index, link);
	return link;
}

function linkAttributesForImage(
	item: model.Element,
	href: string,
	decorators: LinkDecoratorSet,
): Record<string, string> {
	const preserved = normalizePreservedImageLinkAttributes(item.getAttribute(IMAGE_LINK_ATTRIBUTES));
	const runtime = computeLinkRuntimeAttributes(href, decorators, item.getAttributes()).view;
	return {
		...mergeLinkAttributes(preserved, runtime),
		href,
	};
}

type GhsAnchorRuleLike = {
	readonly name?: unknown;
	readonly attributes?: unknown;
	readonly classes?: unknown;
	readonly styles?: unknown;
};

function readAllowedImageLinkAttributes(editor: Editor, link: view.ViewElement): Record<string, string> {
	const rule = readGhsAnchorRule(editor);
	if (!rule) return {};
	const attributes: Record<string, string> = {};
	for (const [rawName, rawValue] of link.getAttributes()) {
		const name = rawName.trim();
		const lowerName = name.toLowerCase();
		const value = String(rawValue);
		if (!SAFE_HTML_ATTRIBUTE_NAME_RE.test(name)) continue;
		if (lowerName === 'href' || lowerName.startsWith('on')) continue;
		if (lowerName === 'class') {
			const classValue = sanitizeAllowedClassValue(value, rule.classes);
			if (classValue) attributes.class = classValue;
			continue;
		}
		if (lowerName === 'style') {
			const styleValue = sanitizeAllowedStyleValue(value, rule.styles);
			if (styleValue) attributes.style = styleValue;
			continue;
		}
		if (!isAllowedGhsAttribute(name, value, rule.attributes)) continue;
		if (SAFE_URL_ATTRIBUTE_RE.test(lowerName) && DANGEROUS_PROTOCOL_RE.test(value)) continue;
		attributes[name] = value;
	}
	return attributes;
}

function readGhsAnchorRule(editor: Editor): GhsAnchorRuleLike | null {
	const config = editor.config.get('generalHtmlSupport');
	if (!config || typeof config !== 'object') return null;
	const allow = (config as { readonly allow?: unknown }).allow;
	if (!Array.isArray(allow)) return null;
	for (const rule of allow) {
		if (!rule || typeof rule !== 'object') continue;
		const record = rule as GhsAnchorRuleLike;
		if (ghsRuleNameMatches(record.name, 'a')) return record;
	}
	return null;
}

function ghsRuleNameMatches(name: unknown, viewName: string): boolean {
	if (typeof name === 'string') return name.toLowerCase() === viewName;
	if (name instanceof RegExp) {
		name.lastIndex = 0;
		return name.test(viewName);
	}
	return false;
}

function sanitizeAllowedClassValue(value: string, policy: unknown): string | null {
	const tokens = value.split(/\s+/).filter(Boolean);
	if (!tokens.length) return null;
	if (policy === true) return tokens.join(' ');
	if (!Array.isArray(policy)) return null;
	const allowed = new Set(policy.filter((item): item is string => typeof item === 'string'));
	const filtered = tokens.filter(token => allowed.has(token));
	return filtered.length > 0 ? filtered.join(' ') : null;
}

function sanitizeAllowedStyleValue(value: string, policy: unknown): string | null {
	if (policy === true) {
		const safe = splitCssDeclarations(value).filter(declaration => !isUnsafeCssValue(declaration));
		return safe.length > 0 ? safe.join('; ') : null;
	}
	if (!policy || typeof policy !== 'object' || Array.isArray(policy)) return null;
	const allowed = policy as Readonly<Record<string, unknown>>;
	const parts: string[] = [];
	for (const declaration of splitCssDeclarations(value)) {
		const separator = declaration.indexOf(':');
		if (separator < 0) continue;
		const name = declaration.slice(0, separator).trim().toLowerCase();
		const styleValue = declaration.slice(separator + 1).trim();
		if (!name || !styleValue || isUnsafeCssValue(styleValue)) continue;
		const matcher = allowed[name];
		if (matcher === true || matcher === styleValue) parts.push(`${name}: ${styleValue}`);
	}
	return parts.length > 0 ? parts.join('; ') : null;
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
		if (char === ';' && depth === 0) {
			if (current.trim()) declarations.push(current.trim());
			current = '';
			continue;
		}
		current += char;
	}
	if (current.trim()) declarations.push(current.trim());
	return declarations;
}

function isAllowedGhsAttribute(name: string, value: string, policy: unknown): boolean {
	if (policy === true) return true;
	if (Array.isArray(policy)) {
		return policy.some(item => typeof item === 'string' && item.toLowerCase() === name.toLowerCase());
	}
	if (!policy || typeof policy !== 'object') return false;
	const record = policy as Readonly<Record<string, unknown>>;
	const matcher = record[name] ?? record[name.toLowerCase()];
	if (matcher === true) return true;
	if (typeof matcher === 'string') return matcher === value;
	if (matcher instanceof RegExp) {
		matcher.lastIndex = 0;
		return matcher.test(value);
	}
	if (Array.isArray(matcher)) return matcher.includes(value);
	return false;
}

function normalizePreservedImageLinkAttributes(value: unknown): Record<string, string> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const attrs: Record<string, string> = {};
	for (const [key, attributeValue] of Object.entries(value)) {
		if (!key || attributeValue == null) continue;
		const lowerKey = key.toLowerCase();
		if (lowerKey === 'href' || lowerKey.startsWith('on') || !SAFE_HTML_ATTRIBUTE_NAME_RE.test(key)) continue;
		attrs[key] = String(attributeValue);
	}
	return attrs;
}

function mergeLinkAttributes(
	preserved: Record<string, string>,
	runtime: Record<string, string>,
): Record<string, string> {
	const merged = { ...preserved };
	for (const [key, value] of Object.entries(runtime)) {
		if ((key === 'class' || key === 'rel') && merged[key]) {
			merged[key] = mergeSpaceSeparatedTokens(merged[key], value);
			continue;
		}
		merged[key] = value;
	}
	return merged;
}

function mergeSpaceSeparatedTokens(first: string, second: string): string {
	return [...new Set(`${first} ${second}`.split(/\s+/).filter(Boolean))].join(' ');
}

function syncLinkAttributes(
	writer: view.DowncastWriter,
	link: view.ViewElement,
	attrs: Record<string, string>,
): void {
	for (const [key, value] of Object.entries(attrs)) writer.setAttribute(link, key, value);
	for (const key of [...link.getAttributeKeys()]) {
		if (!(key in attrs)) writer.removeAttribute(link, key);
	}
}

function readManualDecoratorAttributes(
	link: view.ViewElement,
	decorators: LinkDecoratorSet,
	modelName: typeof IMAGE_BLOCK | typeof IMAGE_INLINE,
	editor: Editor,
): Record<string, true> {
	const attrs: Record<string, true> = {};
	for (const decorator of decorators.manual) {
		if (!editor.model.schema.checkAttribute(modelName, decorator.modelAttribute)) continue;
		if (viewElementMatchesAttributes(link, decorator.attributes) || decorator.defaultValue) {
			attrs[decorator.modelAttribute] = true;
		}
	}
	return attrs;
}

function viewElementMatchesAttributes(element: view.ViewElement, attributes: Record<string, string>): boolean {
	const entries = Object.entries(attributes);
	if (!entries.length) return false;
	return entries.every(([key, expected]) => viewAttributeMatches(element.getAttribute(key), expected, key));
}

function viewAttributeMatches(actual: string | undefined, expected: string, key: string): boolean {
	if (!actual) return false;
	if (key === 'class' || key === 'rel') return includesAllTokens(actual, expected);
	return actual === expected;
}

function includesAllTokens(actual: string, expected: string): boolean {
	const actualTokens = new Set(actual.split(/\s+/).filter(Boolean));
	return expected.split(/\s+/).filter(Boolean).every(token => actualTokens.has(token));
}

function unwrapImgLink(
	writer: view.DowncastWriter,
	figure: view.ViewElement,
	link: view.ViewElement,
	img: view.ViewElement,
): void {
	const index = figure.getChildIndex(link);
	if (index === null) return;
	writer.remove(img);
	writer.remove(link);
	writer.insert(figure, index, img);
}

function unwrapChildLink(
	writer: view.DowncastWriter,
	parent: view.ViewElement,
	link: view.ViewElement,
	child: view.ViewElement,
): void {
	const index = parent.getChildIndex(link);
	if (index === null) return;
	writer.remove(child);
	writer.remove(link);
	writer.insert(parent, index, child);
}

function findInlineImageLink(mapped: view.ViewElement, img: view.ViewElement): view.ViewElement | null {
	if (mapped.name === 'a') return mapped;
	const parent = img.parent;
	return parent instanceof view.ViewElement && parent.name === 'a' ? parent : null;
}

function findFirstViewElement(parent: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of parent.getChildren()) {
		if (child instanceof view.ViewElement) {
			if (child.name === name) return child;
			const nested = findFirstViewElement(child, name);
			if (nested) return nested;
		}
	}
	return null;
}

function isSingleImageAnchor(anchor: view.ViewElement): boolean {
	let imageCount = 0;
	let unsupportedContent = false;
	const visit = (element: view.ViewElement): void => {
		for (const child of element.getChildren()) {
			if (child instanceof view.ViewText) {
				if (child.data.trim()) unsupportedContent = true;
				continue;
			}
			if (!(child instanceof view.ViewElement)) {
				unsupportedContent = true;
				continue;
			}
			if (child.name === 'img') {
				imageCount += 1;
				continue;
			}
			visit(child);
		}
	};
	visit(anchor);
	return !unsupportedContent && imageCount === 1;
}

const DANGEROUS_PROTOCOL_RE = /^\s*(?:javascript|vbscript|data:text\/html)\s*:/i;
const SAFE_URL_ATTRIBUTE_RE = /^(?:src|poster|cite|action|formaction|xlink:href)$/i;
const SAFE_HTML_ATTRIBUTE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.:-]*$/u;
