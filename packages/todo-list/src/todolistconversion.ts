// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import {
	BULLETED_LIST,
	DEFAULT_LIST_INDENT,
	LIST_INDENT_ATTRIBUTE,
	LIST_ITEM_MODEL,
	LIST_MODEL,
	LIST_TYPE_ATTRIBUTE,
	listTypeToViewName,
	viewNameToListType,
	type ListType,
} from '@editor-clone/list';
import { TODO_LIST_CHECKED_ATTRIBUTE } from './constants.js';
import { isTodoListItem, isTodoListItemChecked } from './todolistutils.js';

const TODO_LIST_EDITING_STYLE = 'list-style-type:none';

type UpcastResult = conversion.UpcastResult;
type UpcastElementResult = conversion.UpcastElementResult;

export function registerTodoListUpcast(editor: import('@editor-clone/core').Editor): void {
	editor.conversion.upcast.onElement(
		'ul',
		({ element, consumable, children }) => {
			if (!hasClass(element, 'todo-list')) return null;
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: LIST_MODEL,
				attributes: { [LIST_TYPE_ATTRIBUTE]: BULLETED_LIST, [TODO_LIST_CHECKED_ATTRIBUTE]: true },
				children: normalizeTodoListItems(element, children, BULLETED_LIST, 0),
			};
		},
		priorities.highest,
	);
}

export function registerTodoListDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		LIST_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== LIST_MODEL) return;
			if (!isTodoList(data.item)) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const viewList = createTodoListView(api, editing);
			api.mapper.bindElements(data.item, viewList);
			appendTodoListItems(data.item, viewList, api, editing);
		},
		priorities.highest,
	);

	dispatcher.onInsert(
		LIST_ITEM_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || !isTodoListItem(data.item)) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const li = createTodoListItemView(data.item, api, editing);
			api.mapper.bindElements(data.item, li);
			appendTodoListItemContent(data.item, li, api, editing);
		},
		priorities.highest,
	);

	dispatcher.onAttribute(
		TODO_LIST_CHECKED_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${TODO_LIST_CHECKED_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element)) return;
			if (data.item.name !== LIST_ITEM_MODEL && data.item.name !== LIST_MODEL) return;
			if (!api.consumable.consume(data.item, `attribute:${TODO_LIST_CHECKED_ATTRIBUTE}`)) return;
			if (data.item.name !== LIST_ITEM_MODEL) return;
			const li = api.mapper.toViewElement(data.item);
			if (!li) return;
			if (li.getAttribute('role') === 'checkbox') {
				api.writer.setAttribute(li, 'aria-checked', data.newValue === true ? 'true' : 'false');
			}
			const input = findDescendantElement(li, 'input');
			if (!input) return;
			if (data.newValue === true) api.writer.setAttribute(input, 'checked', 'checked');
			else api.writer.removeAttribute(input, 'checked');
		},
		priorities.highest,
	);
}

function normalizeTodoListItems(
	viewList: view.ViewElement,
	children: readonly UpcastResult[],
	fallbackType: ListType,
	indent: number,
): UpcastElementResult[] {
	const out: UpcastElementResult[] = [];
	const viewItems = [...viewList.getChildren()].filter(isViewListItem);
	let viewItemIndex = 0;

	for (const child of children) {
		if ('type' in child) {
			if (child.data.trim().length > 0) {
				out.push(createTodoListItemResult(false, fallbackType, indent, [child]));
			}
			continue;
		}

		if (child.name === LIST_ITEM_MODEL) {
			const viewItem = viewItems[viewItemIndex++] ?? null;
			const checked = viewItem ? readCheckedState(viewItem) : false;
			out.push(
				createTodoListItemResult(
					checked,
					fallbackType,
					indent,
					normalizeTodoItemChildren(child.children ?? []),
				),
			);
			continue;
		}

		if (child.name === LIST_MODEL) {
			const nestedType = viewNameToListType(viewList.name) ?? fallbackType;
			out.push(...normalizeTodoNestedItems(child.children ?? [], nestedType, indent + 1));
			continue;
		}

		out.push(createTodoListItemResult(false, fallbackType, indent, normalizeTodoItemChildren([child])));
	}
	return out;
}

function normalizeTodoNestedItems(
	children: readonly UpcastResult[],
	fallbackType: ListType,
	indent: number,
): UpcastElementResult[] {
	const out: UpcastElementResult[] = [];
	for (const child of children) {
		if ('type' in child) {
			if (child.data.trim().length > 0) out.push(createTodoListItemResult(false, fallbackType, indent, [child]));
			continue;
		}
		if (child.name === LIST_ITEM_MODEL) {
			out.push(
				createTodoListItemResult(false, fallbackType, indent, normalizeTodoItemChildren(child.children ?? [])),
			);
			continue;
		}
		if (child.name === LIST_MODEL) {
			out.push(...normalizeTodoNestedItems(child.children ?? [], fallbackType, indent + 1));
			continue;
		}
		out.push(createTodoListItemResult(false, fallbackType, indent, normalizeTodoItemChildren([child])));
	}
	return out;
}

function createTodoListItemResult(
	checked: boolean,
	type: ListType,
	indent: number,
	children: readonly UpcastResult[],
): UpcastElementResult {
	return {
		name: LIST_ITEM_MODEL,
		attributes: {
			[LIST_TYPE_ATTRIBUTE]: type,
			[LIST_INDENT_ATTRIBUTE]: indent,
			[TODO_LIST_CHECKED_ATTRIBUTE]: checked,
		},
		children: children.length > 0 ? [...children] : undefined,
	};
}

function normalizeTodoItemChildren(children: readonly UpcastResult[]): UpcastResult[] {
	const flat: UpcastResult[] = [];
	for (const child of children) {
		if ('type' in child) {
			if (child.data.length > 0) flat.push(child);
			continue;
		}
		if (child.name === 'paragraph') {
			flat.push(...normalizeTodoItemChildren(child.children ?? []));
			continue;
		}
		if ((child.children?.length ?? 0) === 0 && child.name !== LIST_MODEL) continue;
		flat.push(child);
	}
	return flat;
}

function createTodoListView(api: conversion.DowncastConversionApi, editing: boolean): view.ViewElement {
	return api.writer.createContainerElement(
		'ul',
		editing
			? { class: 'editor-list editor-list-todo todo-list', style: TODO_LIST_EDITING_STYLE }
			: { class: 'todo-list' },
	);
}

function createNestedListView(
	type: ListType,
	api: conversion.DowncastConversionApi,
	editing: boolean,
	todo: boolean,
): view.ViewElement {
	if (todo) {
		return api.writer.createContainerElement(
			'ul',
			editing
				? { class: 'editor-list editor-list-todo todo-list', style: TODO_LIST_EDITING_STYLE }
				: { class: 'todo-list' },
		);
	}
	const attrs = editing ? { class: `editor-list editor-list-${type}` } : undefined;
	return api.writer.createContainerElement(listTypeToViewName(type), attrs);
}

function createTodoListItemView(
	item: model.Element,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): view.ViewElement {
	return api.writer.createContainerElement(
		'li',
		editing
			? {
					class: 'editor-list-item editor-todo-list__item',
					'data-editor-clone-todo-list-item': 'true',
					role: 'checkbox',
					'aria-checked': isTodoListItemChecked(item) ? 'true' : 'false',
					'aria-keyshortcuts': 'Control+Enter',
					'aria-label': 'To-do item. Press Ctrl+Enter to toggle checkbox.',
				}
			: undefined,
	);
}

function appendTodoListItems(
	modelList: model.Element,
	viewList: view.ViewElement,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): void {
	const stack: StackEntry[] = [{ indent: 0, type: BULLETED_LIST, viewList, lastItem: null }];

	for (const child of modelList.getChildren()) {
		if (!(child instanceof model.Element) || child.name !== LIST_ITEM_MODEL) continue;
		let indent = normalizeIndent(child.getAttribute(LIST_INDENT_ATTRIBUTE));
		const type = normalizeType(child.getAttribute(LIST_TYPE_ATTRIBUTE));
		let top = stack[stack.length - 1]!;
		while (indent < top.indent && stack.length > 1) {
			stack.pop();
			top = stack[stack.length - 1]!;
		}
		if (indent > top.indent) {
			indent = top.lastItem ? Math.min(indent, top.indent + 1) : top.indent;
			while (indent > top.indent && top.lastItem) {
				const nested = createNestedListView(type, api, editing, isTodoListItem(child));
				api.writer.append(top.lastItem, nested);
				stack.push({ indent: top.indent + 1, type, viewList: nested, lastItem: null });
				top = stack[stack.length - 1]!;
			}
		}

		const li = isTodoListItem(child)
			? createTodoListItemView(child, api, editing)
			: api.writer.createContainerElement('li', editing ? { class: 'editor-list-item' } : undefined);
		api.mapper.bindElements(child, li);
		if (isTodoListItem(child)) appendTodoListItemContent(child, li, api, editing);
		else api.convertChildren(child, li);
		api.writer.append(top.viewList, li);
		top.lastItem = li;
	}
}

function appendTodoListItemContent(
	item: model.Element,
	li: view.ViewElement,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): void {
	const label = api.writer.createContainerElement(
		'label',
		editing
			? {
					style: 'display:inline-flex;align-items:flex-start;gap:.35em;max-width:100%',
				}
			: undefined,
	);
	const input = api.writer.createEmptyElement('input');
	api.writer.setAttribute(input, 'type', 'checkbox');
	api.writer.setAttribute(input, 'disabled', 'disabled');
	if (editing) {
		api.writer.setAttribute(input, 'aria-hidden', 'true');
		api.writer.setAttribute(input, 'style', 'pointer-events:none;margin-top:.25em;flex:0 0 auto');
	}
	if (isTodoListItemChecked(item)) api.writer.setAttribute(input, 'checked', 'checked');
	api.writer.append(label, input);
	api.convertChildren(item, label);
	api.writer.append(li, label);
}

function isTodoList(list: model.Element): boolean {
	return list.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE) || [...list.getChildren()].some(isTodoListItem);
}

function hasClass(element: view.ViewElement, className: string): boolean {
	return (element.getAttribute('class') ?? '').split(/\s+/).includes(className);
}

function isViewListItem(child: view.ViewNode): child is view.ViewElement {
	return child instanceof view.ViewElement && child.name === 'li';
}

function readCheckedState(item: view.ViewElement): boolean {
	const input = findDescendantElement(item, 'input');
	if (!input) return false;
	return input.hasAttribute('checked') && input.getAttribute('checked') !== 'false';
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

function normalizeIndent(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : DEFAULT_LIST_INDENT;
}

function normalizeType(value: unknown): ListType {
	return value === 'numbered' ? 'numbered' : BULLETED_LIST;
}

interface StackEntry {
	indent: number;
	type: ListType;
	viewList: view.ViewElement;
	lastItem: view.ViewElement | null;
}
