// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import {
	BULLETED_LIST,
	LIST_MODEL,
	LIST_TYPE_ATTRIBUTE,
	ListEditing,
	normalizeUpcastListItems,
	viewNameToListType,
} from '@editor-clone/list';
import { priorities } from '@editor-clone/utils';
import { LIST_STYLE_ATTRIBUTE } from './constants.js';
import { isListStyleCompatibleWithType, normalizeListStyle, readListStyleOptions } from './liststyleconfig.js';
import { readListStyleFromViewElement, writeListStyleToViewElement } from './liststyleconversion.js';
import { readListPropertiesFromViewElement } from './listpropertiesconversion.js';
import ListStyleCommand from './liststylecommand.js';
import { installGreekNumericCounterStyle } from './greeknumeric.js';

const TODO_LIST_CHECKED_ATTRIBUTE = 'todoListChecked';

/** Registers list marker-style schema, conversion, and command. */
export default class ListStyleEditing extends Plugin {
	static override readonly pluginName = 'ListStyleEditing';
	static override readonly requires = [ListEditing];

	private _releaseGreekNumericCounterStyle: (() => void) | null = null;
	private _counterStyleMountTimer: ReturnType<typeof setTimeout> | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({ listProperties: { styles: readListStyleOptions(editor) } });
		editor.model.schema.extend(LIST_MODEL, { allowAttributes: LIST_STYLE_ATTRIBUTE });

		registerListStyleUpcast(editor);
		registerListStyleDowncast(editor.conversion.dataDowncast);
		registerListStyleDowncast(editor.conversion.editingDowncast);

		editor.addCommand('listStyle', new ListStyleCommand());
		this.listenTo(editor, 'ready', () => this._scheduleCounterStyleMount());
		this.listenTo(editor.model, 'change:data', () => this._mountCounterStyle());
	}

	override destroy(): void {
		if (this._counterStyleMountTimer !== null) {
			clearTimeout(this._counterStyleMountTimer);
			this._counterStyleMountTimer = null;
		}
		this._releaseGreekNumericCounterStyle?.();
		this._releaseGreekNumericCounterStyle = null;
		super.destroy();
	}

	private _scheduleCounterStyleMount(): void {
		this._mountCounterStyle();
		if (this._releaseGreekNumericCounterStyle || this._counterStyleMountTimer !== null) return;
		// Classic and headless adapters attach their editable immediately after
		// the core bootstrap promise resolves. The next task observes that DOM.
		this._counterStyleMountTimer = setTimeout(() => {
			this._counterStyleMountTimer = null;
			this._mountCounterStyle();
		}, 0);
	}

	private _mountCounterStyle(): void {
		if (this._releaseGreekNumericCounterStyle) return;
		const document = this.editor.editing.view.getDomRoot('main')?.ownerDocument;
		if (!document) return;
		const nonce = readStyleNonce(this.editor.config.get('contentStyleNonce') ?? this.editor.config.get('styleNonce'));
		this._releaseGreekNumericCounterStyle = installGreekNumericCounterStyle(document, { nonce });
	}
}

function readStyleNonce(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function registerListStyleUpcast(editor: import('@editor-clone/core').Editor): void {
	for (const viewName of ['ul', 'ol'] as const) {
		editor.conversion.upcast.onElement(
			viewName,
			({ element, consumable, children }) => {
				if (hasTodoListClass(element)) return null;
				const type = viewNameToListType(viewName) ?? BULLETED_LIST;
				const style = readListStyleFromViewElement(element);
				const attributes: Record<string, unknown> = {
					[LIST_TYPE_ATTRIBUTE]: type,
					...readListPropertiesFromViewElement(element, type),
				};
				if (style && isListStyleCompatibleWithType(style, type)) attributes[LIST_STYLE_ATTRIBUTE] = style;
				if (Object.keys(attributes).length === 1) return null;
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
}

function registerListStyleDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onAttribute(
		LIST_STYLE_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${LIST_STYLE_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element) || data.item.name !== LIST_MODEL) return;
			if (isTodoList(data.item)) {
				api.consumable.consume(data.item, `attribute:${LIST_STYLE_ATTRIBUTE}`);
				return;
			}
			if (!api.consumable.consume(data.item, `attribute:${LIST_STYLE_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			writeListStyleToViewElement(api.writer, viewElement, normalizeListStyle(data.newValue));
		},
		priorities.high,
	);
}

function isTodoList(list: model.Element): boolean {
	if (list.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE)) return true;
	return [...list.getChildren()].some(
		child => child instanceof model.Element && child.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE),
	);
}

function hasTodoListClass(element: view.ViewElement): boolean {
	return (element.getAttribute('class') ?? '').split(/\s+/).includes('todo-list');
}
