// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import {
	LIST_MODEL,
	LIST_TYPE_ATTRIBUTE,
	ListEditing,
	normalizeUpcastListItems,
	NUMBERED_LIST,
	viewNameToListType,
} from '@editor-clone/list';
import {
	LIST_REVERSED_ATTRIBUTE,
	LIST_START_ATTRIBUTE,
	LIST_STYLE_ATTRIBUTE,
	ListPropertiesEditing,
	isListStyleCompatibleWithType,
	readListPropertiesFromViewElement,
	readListStyleFromViewElement,
} from '@editor-clone/list-properties';
import { priorities } from '@editor-clone/utils';
import {
	LEGAL_LIST_CLASS,
	LEGAL_LIST_DATA_ATTRIBUTE,
	LEGAL_LIST_NUMBER_ATTRIBUTE,
	LIST_LEGAL_STYLE_ATTRIBUTE,
} from './constants.js';
import { writeLegalNumberingToViewList } from './legalnumbering.js';
import MultiLevelListCommand from './multilevellistcommand.js';

/** Registers legal-style multi-level list numbering. */
export default class MultiLevelListEditing extends Plugin {
	static override readonly pluginName = 'MultiLevelListEditing';
	static override readonly requires = [ListEditing, ListPropertiesEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend(LIST_MODEL, { allowAttributes: LIST_LEGAL_STYLE_ATTRIBUTE });
		registerLegalListUpcast(editor);
		registerLegalListDowncast(editor.conversion.dataDowncast);
		registerLegalListDowncast(editor.conversion.editingDowncast);
		editor.addCommand('legalList', new MultiLevelListCommand());
		installLegalListStyles();
	}
}

function registerLegalListUpcast(editor: import('@editor-clone/core').Editor): void {
	editor.conversion.upcast.onElement(
		'ol',
		({ element, consumable, children }) => {
			if (!isLegalListViewElement(element)) return null;
			const type = viewNameToListType('ol') ?? NUMBERED_LIST;
			const attributes: Record<string, unknown> = {
				[LIST_TYPE_ATTRIBUTE]: type,
				...readListPropertiesFromViewElement(element, type),
				[LIST_LEGAL_STYLE_ATTRIBUTE]: true,
			};
			const style = readListStyleFromViewElement(element);
			if (style && isListStyleCompatibleWithType(style, type)) attributes[LIST_STYLE_ATTRIBUTE] = style;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: LIST_MODEL,
				attributes,
				children: normalizeUpcastListItems(children, type, 0),
			};
		},
		priorities.highest,
	);
}

function registerLegalListDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onAttribute(
		LIST_LEGAL_STYLE_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${LIST_LEGAL_STYLE_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element) || data.item.name !== LIST_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${LIST_LEGAL_STYLE_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			const type = viewNameToListType(viewElement.name);
			writeLegalNumberingToViewList(
				api.writer,
				data.item,
				viewElement,
				type === NUMBERED_LIST && data.newValue === true,
			);
		},
		priorities.high,
	);

	for (const key of [LIST_TYPE_ATTRIBUTE, LIST_START_ATTRIBUTE, LIST_REVERSED_ATTRIBUTE, LIST_STYLE_ATTRIBUTE]) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== LIST_MODEL) return;
				if (data.item.getAttribute(LIST_LEGAL_STYLE_ATTRIBUTE) !== true) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				const type = viewNameToListType(viewElement.name);
				writeLegalNumberingToViewList(api.writer, data.item, viewElement, type === NUMBERED_LIST);
			},
			priorities.low,
		);
	}
}

function isLegalListViewElement(element: view.ViewElement): boolean {
	const classes = (element.getAttribute('class') ?? '').split(/\s+/);
	if (classes.includes(LEGAL_LIST_CLASS)) return true;
	if (element.getAttribute(LEGAL_LIST_DATA_ATTRIBUTE) === 'true') return true;
	if (element.hasAttribute(LEGAL_LIST_NUMBER_ATTRIBUTE)) return true;
	const style = element.getAttribute('style') ?? '';
	return /mso-list\s*:/i.test(style) || /legal-list/i.test(style);
}

function installLegalListStyles(): void {
	if (typeof document === 'undefined' || document.getElementById('editor-clone-legal-list-styles')) return;
	const style = document.createElement('style');
	style.id = 'editor-clone-legal-list-styles';
	style.textContent = `
.ck-content ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"],
.ck-content ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"] ol,
ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"],
ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"] ol {
	list-style-type: none !important;
	padding-inline-start: 2rem;
}
.ck-content ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"] li,
ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"] li {
	display: block;
}
.ck-content ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"] li::before,
ol[${LEGAL_LIST_DATA_ATTRIBUTE}="true"] li::before {
	content: attr(${LEGAL_LIST_NUMBER_ATTRIBUTE}) ". ";
	font-variant-numeric: tabular-nums;
}
`;
	document.head?.appendChild(style);
}
