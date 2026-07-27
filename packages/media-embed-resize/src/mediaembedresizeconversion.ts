// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import {
	isMediaEmbedViewElement,
	MEDIA_EMBED_MODEL,
	MEDIA_EMBED_STYLE,
	MEDIA_PROVIDER_ATTRIBUTE,
	MEDIA_URL_ATTRIBUTE,
	readMediaEmbedStyleAttributeFromClass,
	readMediaEmbedStyleDefinitions,
	readMediaEmbedProviders,
	readUrlFromViewElement,
	resolveMediaEmbed,
} from '@editor-clone/media-embed';
import { priorities } from '@editor-clone/utils';
import { MEDIA_EMBED_WIDTH } from './constants.js';
import { findDescendantViewElement, findMediaEmbedWrapperViewElement } from './mediaembedresizeutils.js';
import { mergeStyle, normalizeMediaEmbedWidth, readMediaEmbedWidthFromViewElement } from './mediaembedresizestyle.js';

const { setMergedStyleAttribute } = view;

/** Upcasts persisted wrapper/iframe width only when the optional resize package is loaded. */
export function registerMediaEmbedWidthUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		'div',
		({ element, consumable }) => {
			const attrs = readMediaEmbedAttributesWithWidth(editor, element);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			const iframe = findDescendantViewElement(element, 'iframe');
			if (iframe) consumable.consume(iframe, 'name');
			return { name: MEDIA_EMBED_MODEL, attributes: attrs };
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'figure',
		({ element, consumable }) => {
			if (!(element.getAttribute('class') ?? '').split(/\s+/).includes('media')) return null;
			const attrs = readMediaEmbedAttributesWithWidth(editor, element);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			const iframe = findDescendantViewElement(element, 'iframe');
			if (iframe) consumable.consume(iframe, 'name');
			return { name: MEDIA_EMBED_MODEL, attributes: attrs };
		},
		priorities.highest,
	);
}

function readMediaEmbedAttributesWithWidth(editor: Editor, element: view.ViewElement): Record<string, unknown> | null {
	if (element.name === 'div' && !isMediaEmbedViewElement(element)) return null;
	const url = readUrlFromViewElement(element);
	if (!url) return null;
	const resolution = resolveMediaEmbed(url, readMediaEmbedProviders(editor));
	if (!resolution) return null;
	const attrs: Record<string, unknown> = {
		[MEDIA_URL_ATTRIBUTE]: resolution.url,
		[MEDIA_PROVIDER_ATTRIBUTE]: resolution.provider,
	};
	if (editor.model.schema.checkAttribute(MEDIA_EMBED_MODEL, MEDIA_EMBED_STYLE)) {
		Object.assign(
			attrs,
			readMediaEmbedStyleAttributeFromClass(
				element.getAttribute('class'),
				readMediaEmbedStyleDefinitions(editor),
			),
		);
	}
	const width = readWidthFromWrapperOrIframe(element);
	if (width) attrs[MEDIA_EMBED_WIDTH] = width;
	return attrs;
}

function readWidthFromWrapperOrIframe(element: view.ViewElement): string | null {
	const wrapperWidth = readMediaEmbedWidthFromViewElement(element);
	if (wrapperWidth) return wrapperWidth;
	const iframe = findDescendantViewElement(element, 'iframe');
	return iframe ? readMediaEmbedWidthFromViewElement(iframe) : null;
}

export function registerMediaEmbedWidthDowncast(
	dataDispatcher: conversion.DowncastDispatcher,
	editingDispatcher: conversion.DowncastDispatcher,
): void {
	registerWidthDowncast(dataDispatcher, false);
	registerWidthDowncast(editingDispatcher, true);
}

function registerWidthDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		MEDIA_EMBED_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== MEDIA_EMBED_MODEL) return;
			writeModelWidthToWrapper(api, data.item, data.item.getAttribute(MEDIA_EMBED_WIDTH), editing);
		},
		priorities.normal,
	);

	dispatcher.onAttribute(
		MEDIA_EMBED_WIDTH,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== MEDIA_EMBED_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${MEDIA_EMBED_WIDTH}`)) return;
			writeModelWidthToWrapper(api, data.item, data.newValue, editing);
		},
		priorities.high,
	);
}

function writeModelWidthToWrapper(
	api: conversion.DowncastConversionApi,
	item: model.Element,
	widthValue: unknown,
	editing: boolean,
): void {
	const wrapper = findMediaEmbedWrapperViewElement(api.mapper.toViewElement(item) ?? null);
	if (!wrapper) return;
	const normalized = normalizeMediaEmbedWidth(widthValue);
	if (!normalized) {
		setMergedStyleAttribute(
			api.writer,
			wrapper,
			mergeStyle(wrapper.getAttribute('style'), {
				width: null,
				'max-width': editing ? '100%' : null,
			}),
		);
		return;
	}
	const styleUpdates: Record<string, string | null | undefined> = { width: normalized };
	if (editing) styleUpdates['max-width'] = '100%';
	setMergedStyleAttribute(api.writer, wrapper, mergeStyle(wrapper.getAttribute('style'), styleUpdates));
}

export function applyPreviewWidth(writer: view.ViewWriter, wrapper: view.ViewElement, widthCss: string): void {
	setMergedStyleAttribute(
		writer,
		wrapper,
		mergeStyle(wrapper.getAttribute('style'), { width: widthCss, 'max-width': '100%' }),
	);
}

export function clearPreviewWidth(writer: view.ViewWriter, wrapper: view.ViewElement, modelWidth: string | null): void {
	setMergedStyleAttribute(
		writer,
		wrapper,
		mergeStyle(wrapper.getAttribute('style'), {
			width: modelWidth ?? null,
			'max-width': '100%',
		}),
	);
}
