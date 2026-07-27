// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { toWidget } from '@editor-clone/widget';
import { isUnsafeCssValue, priorities } from '@editor-clone/utils';
import type { Editor } from '@editor-clone/core';
import {
	MEDIA_EMBED_CLASS,
	MEDIA_EMBED_MARKER,
	MEDIA_EMBED_MODEL,
	MEDIA_EMBED_VIEW,
	MEDIA_HTML_ATTRIBUTES,
	MEDIA_PROVIDER_ATTRIBUTE,
	MEDIA_URL_ATTRIBUTE,
} from './constants.js';
import {
	isMediaEmbedViewElement,
	mediaEmbedDataAttributes,
	mediaEmbedIframeAttributes,
	readMediaEmbedFromModel,
	readUrlFromViewElement,
} from './embedutils.js';
import { resolveMediaEmbedForEditor, shouldPreviewMediaEmbedInEditing } from './mediaproviders.js';
import { MEDIA_EMBED_STYLE } from './style/constants.js';
import { readMediaEmbedStyleDefinitions } from './style/mediaembedstyleconfig.js';
import { readMediaEmbedStyleAttributeFromClass } from './style/mediaembedstyleconversion.js';

export function registerMediaEmbedUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		MEDIA_EMBED_VIEW,
		({ element, consumable }) => {
			if (!isMediaEmbedViewElement(element)) return null;
			const url = readUrlFromViewElement(element);
			if (!url) return null;
			const resolution = resolveMediaEmbedForEditor(editor, url);
			if (!resolution) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: MEDIA_EMBED_MODEL,
				attributes: {
					[MEDIA_URL_ATTRIBUTE]: resolution.url,
					[MEDIA_PROVIDER_ATTRIBUTE]: resolution.provider,
					...readOptionalMediaEmbedStyleAttributes(editor, element),
					...readOptionalMediaEmbedHtmlAttributes(editor, element),
				},
			};
		},
		priorities.high,
	);

	editor.conversion.upcast.onElement(
		'figure',
		({ element, consumable }) => {
			if (!(element.getAttribute('class') ?? '').split(/\s+/).includes('media')) return null;
			const url = readUrlFromViewElement(element);
			if (!url) return null;
			const resolution = resolveMediaEmbedForEditor(editor, url);
			if (!resolution) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: MEDIA_EMBED_MODEL,
				attributes: {
					[MEDIA_URL_ATTRIBUTE]: resolution.url,
					[MEDIA_PROVIDER_ATTRIBUTE]: resolution.provider,
					...readOptionalMediaEmbedStyleAttributes(editor, element),
					...readOptionalMediaEmbedHtmlAttributes(editor, element),
				},
			};
		},
		priorities.high,
	);
}

function readOptionalMediaEmbedStyleAttributes(editor: Editor, element: view.ViewElement): Record<string, unknown> {
	if (!editor.model.schema.checkAttribute(MEDIA_EMBED_MODEL, MEDIA_EMBED_STYLE)) return {};
	return readMediaEmbedStyleAttributeFromClass(element.getAttribute('class'), readMediaEmbedStyleDefinitions(editor));
}

function readOptionalMediaEmbedHtmlAttributes(editor: Editor, element: view.ViewElement): Record<string, unknown> {
	if (!editor.model.schema.checkAttribute(MEDIA_EMBED_MODEL, MEDIA_HTML_ATTRIBUTES)) return {};
	const attributes = readGhsAllowedMediaEmbedAttributes(editor, element);
	return Object.keys(attributes).length > 0 ? { [MEDIA_HTML_ATTRIBUTES]: attributes } : {};
}

export function registerMediaEmbedDataDowncast(dispatcher: conversion.DowncastDispatcher, editor: Editor): void {
	registerMediaEmbedDowncast(dispatcher, editor, false);
}

export function registerMediaEmbedEditingDowncast(dispatcher: conversion.DowncastDispatcher, editor: Editor): void {
	registerMediaEmbedDowncast(dispatcher, editor, true);
}

function registerMediaEmbedDowncast(dispatcher: conversion.DowncastDispatcher, editor: Editor, editing: boolean): void {
	dispatcher.onInsert(
		MEDIA_EMBED_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== MEDIA_EMBED_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const resolution = readMediaEmbedFromModel(editor, data.item);
			const url = (data.item.getAttribute(MEDIA_URL_ATTRIBUTE) as string | undefined) ?? '';
			const viewElement = editing
				? createEditingMediaEmbedView(editor, resolution, api, url, data.item)
				: createDataMediaEmbedView(editor, resolution, api, url, data.item);
			api.mapper.bindElements(data.item, viewElement);
		},
		priorities.high,
	);

	for (const attribute of [MEDIA_URL_ATTRIBUTE, MEDIA_PROVIDER_ATTRIBUTE, MEDIA_HTML_ATTRIBUTES] as const) {
		dispatcher.onAttribute(
			attribute,
			(_info, data, api) => {
				if (!editing) return;
				if (!(data.item instanceof model.Element) || data.item.name !== MEDIA_EMBED_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${attribute}`)) return;
				const resolution = readMediaEmbedFromModel(editor, data.item);
				const viewElement = api.mapper.toViewElement(data.item);
				if (!resolution || !viewElement) return;
				updateEditingMediaEmbedView(editor, viewElement, resolution, api.writer, data.item);
			},
			priorities.high,
		);
	}
}

function createDataMediaEmbedView(
	editor: Editor,
	resolution: ReturnType<typeof readMediaEmbedFromModel>,
	api: conversion.DowncastConversionApi,
	url: string,
	item: model.Element,
): view.ContainerElement {
	const htmlAttributes = readModelMediaEmbedHtmlAttributes(item);
	if (!resolution) {
		// Provider no longer resolves (e.g. config narrowed since the embed was
		// created). Preserve the url in a data attribute so the model's source of
		// truth survives the round-trip instead of being silently dropped.
		return api.writer.createContainerElement(
			MEDIA_EMBED_VIEW,
			mergeMediaEmbedWrapperAttributes(
				{
					class: MEDIA_EMBED_CLASS,
					[MEDIA_EMBED_MARKER]: 'true',
					'data-url': url,
				},
				htmlAttributes,
			),
		);
	}
	const wrapper = api.writer.createContainerElement(
		MEDIA_EMBED_VIEW,
		mergeMediaEmbedWrapperAttributes(mediaEmbedDataAttributes(resolution), htmlAttributes),
	);
	const iframe = api.writer.createContainerElement('iframe');
	for (const [key, value] of Object.entries(mediaEmbedIframeAttributes(editor, resolution))) {
		api.writer.setAttribute(iframe, key, value);
	}
	api.writer.append(wrapper, iframe);
	return wrapper;
}

function createEditingMediaEmbedView(
	editor: Editor,
	resolution: NonNullable<ReturnType<typeof readMediaEmbedFromModel>> | null,
	api: conversion.DowncastConversionApi,
	url: string,
	item: model.Element,
): view.ContainerElement {
	const htmlAttributes = readModelMediaEmbedHtmlAttributes(item);
	if (resolution) {
		const wrapper = api.writer.createContainerElement(
			MEDIA_EMBED_VIEW,
			mergeMediaEmbedWrapperAttributes(
				{
					...mediaEmbedDataAttributes(resolution),
					class: `${MEDIA_EMBED_CLASS} editor-media-embed`,
				},
				htmlAttributes,
			),
		);
		if (shouldPreviewMediaEmbedInEditing(editor)) {
			const iframe = api.writer.createUIElement('iframe');
			writeEditingIframeAttributes(editor, api.writer, iframe, resolution);
			api.writer.append(wrapper, iframe);
		} else {
			const placeholder = api.writer.createContainerElement('span', {
				class: 'editor-media-embed-placeholder',
				'aria-hidden': 'true',
			});
			api.writer.append(placeholder, api.writer.createText(`${resolution.provider} media embed`));
			api.writer.append(wrapper, placeholder);
		}
		toWidget(api.writer, wrapper, {
			label: editor.t('Media embed'),
			className: 'editor-media-embed-widget',
		});
		return wrapper;
	}
	// Unresolved provider: render a visible placeholder widget so the embed is
	// not invisible in the editing view. Preserves the url for re-resolution.
	const placeholder = api.writer.createContainerElement(
		MEDIA_EMBED_VIEW,
		mergeMediaEmbedWrapperAttributes(
			{
				class: `${MEDIA_EMBED_CLASS} editor-media-embed editor-media-embed-unresolved`,
				[MEDIA_EMBED_MARKER]: 'true',
				'data-url': url,
			},
			htmlAttributes,
		),
	);
	toWidget(api.writer, placeholder, {
		label: editor.t('Media embed'),
		className: 'editor-media-embed-widget',
	});
	return placeholder;
}

function updateEditingMediaEmbedView(
	editor: Editor,
	wrapper: view.ViewElement,
	resolution: NonNullable<ReturnType<typeof readMediaEmbedFromModel>>,
	writer: view.DowncastWriter,
	item: model.Element,
): void {
	replaceWrapperAttributes(
		wrapper,
		mergeMediaEmbedWrapperAttributes(
			{
				...readEditingWidgetAttributes(wrapper),
				...mediaEmbedDataAttributes(resolution),
				class: wrapper.getAttribute('class') ?? `${MEDIA_EMBED_CLASS} editor-media-embed`,
			},
			readModelMediaEmbedHtmlAttributes(item),
		),
		writer,
	);
	const iframe = findDescendantElement(wrapper, 'iframe');
	if (iframe) writeEditingIframeAttributes(editor, writer, iframe, resolution);
}

function writeEditingIframeAttributes(
	editor: Editor,
	writer: view.DowncastWriter,
	iframe: view.ViewElement,
	resolution: NonNullable<ReturnType<typeof readMediaEmbedFromModel>>,
): void {
	for (const [key, value] of Object.entries(mediaEmbedIframeAttributes(editor, resolution))) {
		writer.setAttribute(iframe, key, value);
	}
	writer.setAttribute(iframe, 'srcdoc', editingIframeSrcdoc(resolution.provider));
	writer.setAttribute(iframe, 'data-preview-src', resolution.iframeSrc);
}

function editingIframeSrcdoc(provider: string): string {
	return `<!doctype html><html><body style="margin:0;font:14px system-ui,sans-serif;display:grid;place-items:center;height:100%;background:#f8fafc;color:#475569">${provider} media embed</body></html>`;
}

type GhsAttributePolicy =
	| true
	| readonly string[]
	| Readonly<Record<string, true | string | RegExp | readonly string[]>>;

interface GhsAllowRuleLike {
	readonly name?: unknown;
	readonly attributes?: GhsAttributePolicy;
	readonly classes?: true | readonly string[];
	readonly styles?: true | Readonly<Record<string, string | true>>;
}

interface GhsConfigLike {
	readonly allow?: readonly GhsAllowRuleLike[];
	readonly disallow?: readonly GhsAllowRuleLike[];
}

const MEDIA_EMBED_STRUCTURAL_ATTRIBUTES = new Set([MEDIA_EMBED_MARKER, 'data-url', 'data-oembed-url', 'data-provider']);

function readGhsAllowedMediaEmbedAttributes(editor: Editor, element: view.ViewElement): Record<string, string> {
	const config = readGhsConfigLike(editor.config.get('generalHtmlSupport'));
	const allowRule = findGhsAllowRuleLike(element.name, config);
	if (!allowRule) return {};
	const out: Record<string, string> = {};

	for (const [name, value] of element.getAttributes()) {
		const lowerName = name.toLowerCase();
		if (MEDIA_EMBED_STRUCTURAL_ATTRIBUTES.has(lowerName) || lowerName.startsWith('on')) continue;

		if (lowerName === 'class') {
			const classes = filterAllowedClasses(value, allowRule.classes);
			if (classes) out.class = classes;
			continue;
		}

		if (lowerName === 'style') {
			const style = filterAllowedStyles(value, allowRule.styles);
			if (style) out.style = style;
			continue;
		}

		if (isAllowedAttribute(name, value, allowRule.attributes)) {
			out[name] = value;
		}
	}

	return out;
}

function readGhsConfigLike(raw: unknown): GhsConfigLike {
	if (!raw || typeof raw !== 'object') return {};
	const value = raw as GhsConfigLike;
	return {
		allow: Array.isArray(value.allow) ? value.allow : [],
		disallow: Array.isArray(value.disallow) ? value.disallow : [],
	};
}

function findGhsAllowRuleLike(viewName: string, config: GhsConfigLike): GhsAllowRuleLike | null {
	if ((config.disallow ?? []).some(rule => ghsRuleNameMatches(rule.name, viewName))) return null;
	return (config.allow ?? []).find(rule => ghsRuleNameMatches(rule.name, viewName)) ?? null;
}

function ghsRuleNameMatches(pattern: unknown, viewName: string): boolean {
	if (pattern instanceof RegExp) {
		pattern.lastIndex = 0;
		return pattern.test(viewName);
	}
	return typeof pattern === 'string' && pattern === viewName;
}

function filterAllowedClasses(value: string, policy: GhsAllowRuleLike['classes']): string {
	if (!policy) return '';
	const classes = value.split(/\s+/).filter(Boolean);
	const allowed = policy === true ? classes : classes.filter(className => policy.includes(className));
	return allowed.join(' ');
}

function filterAllowedStyles(value: string, policy: GhsAllowRuleLike['styles']): string {
	if (!policy || isUnsafeCssValue(value)) return '';
	const declarations = value
		.split(';')
		.map(part => part.trim())
		.filter(Boolean)
		.filter(part => {
			const [name, ...rest] = part.split(':');
			if (!name || rest.length === 0) return false;
			const property = name.trim().toLowerCase();
			if (!property || property.startsWith('-moz-binding')) return false;
			return policy === true || Object.prototype.hasOwnProperty.call(policy, property);
		});
	return declarations.join(';');
}

function isAllowedAttribute(name: string, value: string, policy: GhsAttributePolicy | undefined): boolean {
	if (!policy) return false;
	if (policy === true) return true;
	if (Array.isArray(policy)) return policy.includes(name) || policy.includes(name.toLowerCase());
	const matchers = policy as Readonly<Record<string, true | string | RegExp | readonly string[]>>;
	const matcher = matchers[name] ?? matchers[name.toLowerCase()];
	if (matcher === undefined) return false;
	if (matcher === true) return true;
	if (typeof matcher === 'string') return matcher === value;
	if (matcher instanceof RegExp) {
		matcher.lastIndex = 0;
		return matcher.test(value);
	}
	return Array.isArray(matcher) && matcher.includes(value);
}

function readModelMediaEmbedHtmlAttributes(element: model.Element): Record<string, string> {
	const value = element.getAttribute(MEDIA_HTML_ATTRIBUTES);
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const out: Record<string, string> = {};
	for (const [key, attrValue] of Object.entries(value as Record<string, unknown>)) {
		if (typeof attrValue !== 'string' || key.toLowerCase().startsWith('on')) continue;
		if (MEDIA_EMBED_STRUCTURAL_ATTRIBUTES.has(key.toLowerCase())) continue;
		out[key] = attrValue;
	}
	return out;
}

function readEditingWidgetAttributes(element: view.ViewElement): Record<string, string> {
	const out: Record<string, string> = {};
	for (const key of ['data-editor-clone-widget', 'contenteditable', 'role', 'aria-label']) {
		const value = element.getAttribute(key);
		if (value !== undefined) out[key] = value;
	}
	for (const key of element.getAttributeKeys()) {
		if (!key.startsWith('data-editor-clone-block-')) continue;
		const value = element.getAttribute(key);
		if (value !== undefined) out[key] = value;
	}
	return out;
}

function mergeMediaEmbedWrapperAttributes(
	base: Record<string, string>,
	htmlAttributes: Record<string, string>,
): Record<string, string> {
	const out = { ...htmlAttributes, ...base };
	const mergedClass = mergeClassNames(base.class, htmlAttributes.class);
	if (mergedClass) out.class = mergedClass;
	return out;
}

function mergeClassNames(...values: Array<string | undefined>): string {
	const seen = new Set<string>();
	const classes: string[] = [];
	for (const value of values) {
		for (const className of (value ?? '').split(/\s+/)) {
			if (!className || seen.has(className)) continue;
			seen.add(className);
			classes.push(className);
		}
	}
	return classes.join(' ');
}

function replaceWrapperAttributes(
	element: view.ViewElement,
	attributes: Record<string, string>,
	writer: view.DowncastWriter,
): void {
	for (const key of [...element.getAttributeKeys()]) {
		writer.removeAttribute(element, key);
	}
	for (const [key, value] of Object.entries(attributes)) {
		writer.setAttribute(element, key, value);
	}
}

function findDescendantElement(root: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of root.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const nested = findDescendantElement(child, name);
		if (nested) return nested;
	}
	return null;
}
