// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { conversion, model } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	DEFINITION_DESCRIPTION_MODEL,
	DEFINITION_DESCRIPTION_VIEW,
	DEFINITION_LIST_MODEL,
	DEFINITION_LIST_VIEW,
	DEFINITION_TERM_MODEL,
	DEFINITION_TERM_VIEW,
} from './constants.js';

/** Registers semantic DL/DT/DD data and editing conversion. */
export function registerDefinitionListConversion(editor: Editor): void {
	registerUpcast(editor);
	registerDowncast(editor.conversion.dataDowncast, false);
	registerDowncast(editor.conversion.editingDowncast, true);
}

function registerUpcast(editor: Editor): void {
	for (const [viewName, modelName] of [
		[DEFINITION_TERM_VIEW, DEFINITION_TERM_MODEL],
		[DEFINITION_DESCRIPTION_VIEW, DEFINITION_DESCRIPTION_MODEL],
	] as const) {
		editor.conversion.upcast.onElement(
			viewName,
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return {
					name: modelName,
					children: flattenInlineParagraphWrappers(children),
				};
			},
			priorities.high,
		);
	}

	editor.conversion.upcast.onElement(
		DEFINITION_LIST_VIEW,
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			const items = children.filter(
				(child): child is conversion.UpcastElementResult =>
					'name' in child &&
					(child.name === DEFINITION_TERM_MODEL || child.name === DEFINITION_DESCRIPTION_MODEL),
			);
			return {
				name: DEFINITION_LIST_MODEL,
				children: items.length > 0 ? items : [{ name: DEFINITION_TERM_MODEL }, { name: DEFINITION_DESCRIPTION_MODEL }],
			};
		},
		priorities.high,
	);
}

function registerDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		DEFINITION_LIST_MODEL,
		(info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== DEFINITION_LIST_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const attributes = editing ? { class: 'editor-definition-list' } : undefined;
			const viewList = api.writer.createContainerElement(DEFINITION_LIST_VIEW, attributes);
			api.mapper.bindElements(data.item, viewList);
			api.convertChildren(data.item, viewList);
			info.stop();
		},
		priorities.high,
	);

	for (const [modelName, viewName, editingClass] of [
		[DEFINITION_TERM_MODEL, DEFINITION_TERM_VIEW, 'editor-definition-list__term'],
		[DEFINITION_DESCRIPTION_MODEL, DEFINITION_DESCRIPTION_VIEW, 'editor-definition-list__description'],
	] as const) {
		dispatcher.onInsert(
			modelName,
			(info, data, api) => {
				if (!(data.item instanceof model.Element) || data.item.name !== modelName) return;
				if (!api.consumable.consume(data.item, 'name')) return;
				const attributes = editing ? { class: editingClass } : undefined;
				const item = editing
					? api.writer.createEditableElement(viewName, attributes)
					: api.writer.createContainerElement(viewName, attributes);
				api.mapper.bindElements(data.item, item);
				api.convertChildren(data.item, item);
				info.stop();
			},
			priorities.high,
		);
	}
}
