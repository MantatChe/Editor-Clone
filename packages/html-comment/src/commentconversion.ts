// SPDX-License-Identifier: MIT

import { dataprocessor, model, view, type conversion } from '@editor-clone/engine';

const { decodeHtmlCommentAttribute, HTML_COMMENT_DATA_ATTR, HTML_COMMENT_PLACEHOLDER_ATTR, HTML_COMMENT_VIEW } =
	dataprocessor;
import { priorities } from '@editor-clone/utils';
import { HTML_COMMENT_ATTRIBUTE, HTML_COMMENT_MODEL } from './constants.js';

export function registerHtmlCommentUpcast(editor: import('@editor-clone/core').Editor): void {
	editor.conversion.upcast.onElement(
		'span',
		({ element, consumable }) => {
			const encoded = element.getAttribute(HTML_COMMENT_PLACEHOLDER_ATTR);
			if (!encoded) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: HTML_COMMENT_MODEL,
				attributes: { [HTML_COMMENT_ATTRIBUTE]: decodeHtmlCommentAttribute(encoded) },
			};
		},
		priorities.high,
	);
	editor.conversion.upcast.onElement(
		HTML_COMMENT_VIEW,
		({ element, consumable }) => {
			const comment = element.getAttribute(HTML_COMMENT_DATA_ATTR);
			if (typeof comment !== 'string') return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: HTML_COMMENT_MODEL,
				attributes: { [HTML_COMMENT_ATTRIBUTE]: comment },
			};
		},
		priorities.high,
	);
}

export function registerHtmlCommentDataDowncast(dispatcher: conversion.DowncastDispatcher): void {
	registerHtmlCommentDowncast(dispatcher, false);
}

export function registerHtmlCommentEditingDowncast(dispatcher: conversion.DowncastDispatcher): void {
	registerHtmlCommentDowncast(dispatcher, true);
}

function registerHtmlCommentDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		HTML_COMMENT_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== HTML_COMMENT_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const comment = readCommentAttribute(data.item);
			if (comment === null) return;
			const viewElement = editing ? createEditingCommentView(comment, api) : createDataCommentView(comment, api);
			api.mapper.bindElements(data.item, viewElement);
		},
		priorities.high,
	);

	dispatcher.onAttribute(
		HTML_COMMENT_ATTRIBUTE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== HTML_COMMENT_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${HTML_COMMENT_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			const comment = typeof data.newValue === 'string' ? data.newValue : '';
			if (editing) {
				api.writer.setAttribute(viewElement, 'data-editor-clone-html-comment-label', comment);
				return;
			}
			api.writer.setAttribute(viewElement, HTML_COMMENT_DATA_ATTR, comment);
		},
		priorities.high,
	);
}

function createDataCommentView(comment: string, api: conversion.DowncastConversionApi): view.ViewElement {
	const element = api.writer.createEmptyElement(HTML_COMMENT_VIEW);
	api.writer.setAttribute(element, HTML_COMMENT_DATA_ATTR, comment);
	return element;
}

function createEditingCommentView(comment: string, api: conversion.DowncastConversionApi): view.ViewElement {
	const element = api.writer.createContainerElement('span', {
		class: 'editor-html-comment',
		'data-editor-clone-html-comment-label': comment,
		contenteditable: 'false',
		'aria-label': 'HTML comment',
	});
	return element;
}

function readCommentAttribute(item: model.Element): string | null {
	const value = item.getAttribute(HTML_COMMENT_ATTRIBUTE);
	return typeof value === 'string' ? value : null;
}
