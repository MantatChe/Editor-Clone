// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, type conversion } from '@editor-clone/engine';
import { LIST_MODEL, LIST_TYPE_ATTRIBUTE, ListEditing, normalizeListType } from '@editor-clone/list';
import { priorities } from '@editor-clone/utils';
import { LIST_REVERSED_ATTRIBUTE, LIST_START_ATTRIBUTE } from './constants.js';
import { writeListReversedToViewElement, writeListStartToViewElement } from './listpropertiesconversion.js';
import ListPropertiesCommand from './listpropertiescommand.js';

/** Registers numbered-list start/reversed schema, conversion, and command. */
export default class ListPropertiesEditing extends Plugin {
	static override readonly pluginName = 'ListPropertiesEditing';
	static override readonly requires = [ListEditing];

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend(LIST_MODEL, { allowAttributes: [LIST_START_ATTRIBUTE, LIST_REVERSED_ATTRIBUTE] });
		registerListPropertyDowncast(editor.conversion.dataDowncast);
		registerListPropertyDowncast(editor.conversion.editingDowncast);
		editor.addCommand('listProperties', new ListPropertiesCommand());
		editor.addCommand('reverseList', new ListPropertiesCommand({ toggleReversedWhenEmpty: true }));
	}
}

function registerListPropertyDowncast(dispatcher: conversion.DowncastDispatcher): void {
	for (const key of [LIST_START_ATTRIBUTE, LIST_REVERSED_ATTRIBUTE]) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (!(data.item instanceof model.Element) || data.item.name !== LIST_MODEL) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				const type = normalizeListType(data.item.getAttribute(LIST_TYPE_ATTRIBUTE));
				if (key === LIST_START_ATTRIBUTE)
					writeListStartToViewElement(api.writer, viewElement, data.newValue, type);
				else writeListReversedToViewElement(api.writer, viewElement, data.newValue, type);
			},
			priorities.high,
		);
	}
}
