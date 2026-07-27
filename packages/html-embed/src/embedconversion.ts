// SPDX-License-Identifier: MIT

import { createRawViewElementFromHtml, serializeViewElementOuterHtml } from '@editor-clone/general-html-support';
import { model, view, type conversion } from '@editor-clone/engine';
import { toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import {
	HTML_CONTENT_ATTRIBUTE,
	HTML_EMBED_CLASS,
	HTML_EMBED_MARKER,
	HTML_EMBED_MODEL,
	HTML_EMBED_VIEW,
} from './constants.js';
import { isHtmlEmbedViewElement, sanitizeHtmlEmbedPreview, scopeHtmlEmbedStyleTags } from './embedutils.js';

export function registerHtmlEmbedUpcast(editor: import('@editor-clone/core').Editor): void {
	editor.conversion.upcast.onElement(
		HTML_EMBED_VIEW,
		({ element, consumable }) => {
			if (!isHtmlEmbedViewElement(element)) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: HTML_EMBED_MODEL,
				attributes: { [HTML_CONTENT_ATTRIBUTE]: scopeHtmlEmbedStyleTags(serializeViewElementOuterHtml(element)) },
				children: [],
			};
		},
		priorities.high,
	);
}

export function registerHtmlEmbedDataDowncast(dispatcher: conversion.DowncastDispatcher): void {
	registerHtmlEmbedDowncast(dispatcher, false);
}

export function registerHtmlEmbedEditingDowncast(dispatcher: conversion.DowncastDispatcher): void {
	registerHtmlEmbedDowncast(dispatcher, true);
}

function registerHtmlEmbedDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		HTML_EMBED_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== HTML_EMBED_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const html = readHtmlContent(data.item);
			if (!html) return;
			const viewElement = editing ? createEditingHtmlEmbedView(html, api) : createDataHtmlEmbedView(html, api);
			api.mapper.bindElements(data.item, viewElement);
		},
		priorities.high,
	);

	dispatcher.onAttribute(
		HTML_CONTENT_ATTRIBUTE,
		(_info, data, api) => {
			if (!editing) return;
			if (!(data.item instanceof model.Element) || data.item.name !== HTML_EMBED_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${HTML_CONTENT_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			const html = typeof data.newValue === 'string' ? data.newValue : '';
			updateEditingHtmlEmbedView(viewElement, html, api.writer);
		},
		priorities.high,
	);
}

function createDataHtmlEmbedView(html: string, api: conversion.DowncastConversionApi): view.ViewElement {
	const viewDoc = api.writer.document;
	if (!viewDoc) {
		return api.writer.createContainerElement(HTML_EMBED_VIEW);
	}
	return createRawViewElementFromHtml(html, viewDoc);
}

function createEditingHtmlEmbedView(html: string, api: conversion.DowncastConversionApi): view.ViewElement {
	const wrapper = api.writer.createContainerElement(HTML_EMBED_VIEW, {
		class: HTML_EMBED_CLASS,
		[HTML_EMBED_MARKER]: 'true',
		style: 'clear:both',
	});
	const iframe = api.writer.createUIElement('iframe');
	writePreviewAttributes(api.writer, iframe, html);
	api.writer.append(wrapper, iframe);
	toWidget(api.writer, wrapper, { label: 'HTML embed', className: 'editor-html-embed-widget' });
	return wrapper;
}

function updateEditingHtmlEmbedView(wrapper: view.ViewElement, html: string, writer: view.DowncastWriter): void {
	const iframe = findDescendantElement(wrapper, 'iframe');
	if (!iframe) return;
	writePreviewAttributes(writer, iframe, html);
}

function writePreviewAttributes(writer: view.DowncastWriter, iframe: view.ViewElement, html: string): void {
	writer.setAttribute(iframe, 'sandbox', '');
	writer.setAttribute(iframe, 'srcdoc', sanitizeHtmlEmbedPreview(html));
	writer.setAttribute(iframe, 'title', 'HTML embed preview');
}

function readHtmlContent(item: model.Element): string | null {
	const value = item.getAttribute(HTML_CONTENT_ATTRIBUTE);
	return typeof value === 'string' && value.length > 0 ? value : null;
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
