// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { toWidget } from '@editor-clone/widget';
import { priorities } from '@editor-clone/utils';
import type { Editor } from '@editor-clone/core';
import {
	DEFAULT_MAX_HEADING_LEVEL,
	MAX_HEADING_LEVEL_ATTRIBUTE,
	TABLE_OF_CONTENTS_CLASS,
	TABLE_OF_CONTENTS_MARKER,
	TABLE_OF_CONTENTS_MODEL,
	TABLE_OF_CONTENTS_VIEW,
} from './constants.js';
import { collectTocEntries } from './tocentries.js';
import { appendNestedListItems, LIST_CLASS } from './toclist.js';
import { refreshTableOfContentsWidget } from './tocrefresh.js';

export function registerTableOfContentsUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		TABLE_OF_CONTENTS_VIEW,
		({ element, consumable }) => {
			if (
				element.getAttribute('class')?.split(/\s+/).includes(TABLE_OF_CONTENTS_CLASS) !== true &&
				element.getAttribute(TABLE_OF_CONTENTS_MARKER) !== 'true'
			) {
				return null;
			}
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: TABLE_OF_CONTENTS_MODEL,
				attributes: { [MAX_HEADING_LEVEL_ATTRIBUTE]: DEFAULT_MAX_HEADING_LEVEL },
			};
		},
		priorities.high,
	);
}

export function registerTableOfContentsDataDowncast(dispatcher: conversion.DowncastDispatcher, editor: Editor): void {
	registerTableOfContentsDowncast(dispatcher, editor, false);
}

export function registerTableOfContentsEditingDowncast(
	dispatcher: conversion.DowncastDispatcher,
	editor: Editor,
): void {
	registerTableOfContentsDowncast(dispatcher, editor, true);
}

function registerTableOfContentsDowncast(
	dispatcher: conversion.DowncastDispatcher,
	editor: Editor,
	editing: boolean,
): void {
	dispatcher.onInsert(
		TABLE_OF_CONTENTS_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== TABLE_OF_CONTENTS_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;

			const entries = collectTocEntries(editor, data.item);
			const viewElement = editing
				? createEditingTableOfContentsView(editor, api)
				: createDataTableOfContentsView(editor, entries, api);
			api.mapper.bindElements(data.item, viewElement);
			if (editing) refreshTableOfContentsWidget(editor, data.item);
		},
		priorities.high,
	);

	if (editing) {
		dispatcher.onAttribute(
			MAX_HEADING_LEVEL_ATTRIBUTE,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== TABLE_OF_CONTENTS_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${MAX_HEADING_LEVEL_ATTRIBUTE}`)) return;
				refreshTableOfContentsWidget(editor, data.item);
			},
			priorities.high,
		);
	}
}

function createDataTableOfContentsView(
	editor: Editor,
	entries: ReturnType<typeof collectTocEntries>,
	api: conversion.DowncastConversionApi,
): view.ContainerElement {
	const nav = api.writer.createContainerElement(TABLE_OF_CONTENTS_VIEW, {
		class: TABLE_OF_CONTENTS_CLASS,
		[TABLE_OF_CONTENTS_MARKER]: 'true',
		'aria-label': 'Table of contents',
	});
	const list = api.writer.createContainerElement('ol', { class: LIST_CLASS });
	appendNestedListItems(api.writer, list, entries, editor.t('Untitled'));
	api.writer.append(nav, list);
	return nav;
}

function createEditingTableOfContentsView(
	editor: Editor,
	api: conversion.DowncastConversionApi,
): view.ContainerElement {
	const nav = api.writer.createContainerElement(TABLE_OF_CONTENTS_VIEW, {
		class: `${TABLE_OF_CONTENTS_CLASS} editor-table-of-contents`,
		[TABLE_OF_CONTENTS_MARKER]: 'true',
		'aria-label': editor.t('Table of contents'),
	});
	const list = api.writer.createUIElement('ol');
	api.writer.append(nav, list);
	toWidget(api.writer, nav, {
		label: editor.t('Table of contents'),
		className: 'editor-table-of-contents-widget',
	});
	return nav;
}
