// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { EDITOR_WIDGET_ATTRIBUTE, EDITOR_WIDGET_CLASS, toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import {
	RICH_EMBED_CARD_CLASS,
	RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE,
	RICH_EMBED_CARD_EDITING_CLASS,
	RICH_EMBED_CARD_IMAGE_ATTRIBUTE,
	RICH_EMBED_CARD_MARKER,
	RICH_EMBED_CARD_MODEL,
	RICH_EMBED_CARD_PROVIDER_ATTRIBUTE,
	RICH_EMBED_CARD_TITLE_ATTRIBUTE,
	RICH_EMBED_CARD_URL_ATTRIBUTE,
	RICH_EMBED_CARD_VIEW,
} from './constants.js';
import {
	compactAttributes,
	readRichCardFromModel,
	readRichCardFromViewElement,
	richCardDataAttributes,
	type RichEmbedCardAttributes,
} from './richcardutils.js';

const RICH_CARD_MODEL_ATTRIBUTES = [
	RICH_EMBED_CARD_URL_ATTRIBUTE,
	RICH_EMBED_CARD_TITLE_ATTRIBUTE,
	RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE,
	RICH_EMBED_CARD_IMAGE_ATTRIBUTE,
	RICH_EMBED_CARD_PROVIDER_ATTRIBUTE,
] as const;

const SAFE_EDITING_IMAGE_SRC = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

export function registerRichEmbedCardUpcast(editor: Editor): void {
	for (const viewName of [RICH_EMBED_CARD_VIEW, 'article', 'div'] as const) {
		editor.conversion.upcast.onElement(
			viewName,
			({ element, consumable }) => {
				if (!isRichCardWrapper(element)) return null;
				const attrs = readRichCardFromViewElement(element);
				if (!attrs) return null;
				if (!consumable.consume(element, 'name')) return null;
				return {
					name: RICH_EMBED_CARD_MODEL,
					attributes: compactAttributes({
						[RICH_EMBED_CARD_URL_ATTRIBUTE]: attrs.url,
						[RICH_EMBED_CARD_TITLE_ATTRIBUTE]: attrs.title,
						[RICH_EMBED_CARD_DESCRIPTION_ATTRIBUTE]: attrs.description,
						[RICH_EMBED_CARD_IMAGE_ATTRIBUTE]: attrs.image,
						[RICH_EMBED_CARD_PROVIDER_ATTRIBUTE]: attrs.provider,
					}),
					children: [],
				};
			},
			priorities.highest,
		);
	}
}

export function registerRichEmbedCardDataDowncast(dispatcher: conversion.DowncastDispatcher): void {
	registerRichEmbedCardDowncast(dispatcher, false);
}

export function registerRichEmbedCardEditingDowncast(dispatcher: conversion.DowncastDispatcher): void {
	registerRichEmbedCardDowncast(dispatcher, true);
}

function registerRichEmbedCardDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		RICH_EMBED_CARD_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== RICH_EMBED_CARD_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const viewElement = editing ? createEditingCardView(data.item, api) : createDataCardView(data.item, api);
			if (!viewElement) return;
			api.mapper.bindElements(data.item, viewElement);
		},
		priorities.high,
	);

	for (const attribute of RICH_CARD_MODEL_ATTRIBUTES) {
		dispatcher.onAttribute(
			attribute,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== RICH_EMBED_CARD_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${attribute}`)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				const attrs = readRichCardFromModel(data.item);
				if (!attrs) return;
				if (editing) writeEditingCardView(viewElement, attrs, api.writer);
				else writeDataCardView(viewElement, attrs, api.writer);
			},
			priorities.high,
		);
	}
}

function createDataCardView(item: model.Element, api: conversion.DowncastConversionApi): view.ContainerElement | null {
	const attrs = readRichCardFromModel(item);
	if (!attrs) return null;
	const figure = api.writer.createContainerElement(RICH_EMBED_CARD_VIEW);
	writeDataCardView(figure, attrs, api.writer);
	return figure;
}

function createEditingCardView(
	item: model.Element,
	api: conversion.DowncastConversionApi,
): view.ContainerElement | null {
	const attrs = readRichCardFromModel(item);
	if (!attrs) return null;
	const figure = api.writer.createContainerElement(RICH_EMBED_CARD_VIEW);
	writeEditingCardView(figure, attrs, api.writer);
	toWidget(api.writer, figure, { label: 'Rich embed card', className: 'editor-rich-embed-card-widget' });
	return figure;
}

function writeDataCardView(
	figure: view.ViewElement,
	attrs: RichEmbedCardAttributes,
	writer: view.DowncastWriter,
): void {
	replaceAttributes(
		figure,
		{
			class: RICH_EMBED_CARD_CLASS,
			...richCardDataAttributes(attrs),
		},
		writer,
	);
	writer.clear(figure);
	if (attrs.image) writer.append(figure, createCardImage(attrs, writer, false));
	writer.append(figure, createCardBody(attrs, writer, false));
}

function writeEditingCardView(
	figure: view.ViewElement,
	attrs: RichEmbedCardAttributes,
	writer: view.DowncastWriter,
): void {
	replaceAttributes(
		figure,
		{
			class: `${RICH_EMBED_CARD_CLASS} ${RICH_EMBED_CARD_EDITING_CLASS} ${EDITOR_WIDGET_CLASS} editor-rich-embed-card-widget`,
			...richCardDataAttributes(attrs),
			[EDITOR_WIDGET_ATTRIBUTE]: 'true',
			contenteditable: 'false',
			role: 'group',
			'aria-label': `Rich embed card: ${attrs.title ?? attrs.url}`,
			title: attrs.title ?? attrs.url,
		},
		writer,
	);
	writer.clear(figure);
	if (attrs.image) writer.append(figure, createCardImage(attrs, writer, true));
	writer.append(figure, createCardBody(attrs, writer, true));
}

function createCardImage(
	attrs: RichEmbedCardAttributes,
	writer: view.DowncastWriter,
	editing: boolean,
): view.EmptyElement {
	const image = writer.createEmptyElement('img');
	writer.setAttribute(image, 'class', 'rich-embed-card__image');
	if (editing) {
		writer.setAttribute(image, 'src', SAFE_EDITING_IMAGE_SRC);
		writer.setAttribute(image, 'data-preview-src', attrs.image!);
	} else {
		writer.setAttribute(image, 'src', attrs.image!);
	}
	writer.setAttribute(image, 'alt', attrs.title ?? attrs.provider ?? '');
	writer.setAttribute(image, 'loading', 'lazy');
	return image;
}

function createCardBody(
	attrs: RichEmbedCardAttributes,
	writer: view.DowncastWriter,
	editing: boolean,
): view.ViewElement {
	const body = writer.createContainerElement('div', { class: 'rich-embed-card__body' });
	if (attrs.provider)
		writer.append(body, createTextElement('div', 'rich-embed-card__provider', attrs.provider, writer));
	const title = writer.createContainerElement('a', {
		class: 'rich-embed-card__title',
		href: attrs.url,
		...(editing ? { tabindex: '-1' } : {}),
	});
	writer.append(title, writer.createText(attrs.title ?? attrs.url));
	writer.append(body, title);
	if (attrs.description) {
		writer.append(body, createTextElement('p', 'rich-embed-card__description', attrs.description, writer));
	}
	writer.append(body, createTextElement('div', 'rich-embed-card__url', attrs.url, writer));
	return body;
}

function createTextElement(
	name: string,
	className: string,
	text: string,
	writer: view.DowncastWriter,
): view.ViewElement {
	const element = writer.createContainerElement(name, { class: className });
	writer.append(element, writer.createText(text));
	return element;
}

function isRichCardWrapper(element: view.ViewElement): boolean {
	return (
		element.getAttribute(RICH_EMBED_CARD_MARKER) === 'true' ||
		(element.getAttribute('class') ?? '').split(/\s+/).includes(RICH_EMBED_CARD_CLASS)
	);
}

function replaceAttributes(
	element: view.ViewElement,
	attributes: Record<string, string>,
	writer: view.DowncastWriter,
): void {
	for (const key of [...element.getAttributeKeys()]) writer.removeAttribute(element, key);
	for (const [key, value] of Object.entries(attributes)) writer.setAttribute(element, key, value);
}
