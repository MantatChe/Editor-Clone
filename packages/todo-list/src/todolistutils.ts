// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { findListItemAtPosition, isListItem } from '@editor-clone/list';
import { TODO_LIST_CHECKED_ATTRIBUTE } from './constants.js';

export function isTodoListItem(item: unknown): item is model.Element {
	return isListItem(item) && item.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE);
}

export function isTodoListItemChecked(item: model.Element): boolean {
	return item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE) === true;
}

export function findTodoListItemAtSelection(selection: model.Selection): model.Element | null {
	const item = findListItemAtPosition(selection.getFirstPosition());
	return isTodoListItem(item) ? item : null;
}

export function collectTodoListItems(root: model.Element | model.DocumentFragment): model.Element[] {
	const items: model.Element[] = [];
	for (const child of root.getChildren()) {
		if (child instanceof model.Element) {
			if (isTodoListItem(child)) items.push(child);
			items.push(...collectTodoListItems(child));
		}
	}
	return items;
}

export function setTodoChecked(writer: model.Writer, item: model.Element, checked: boolean): void {
	writer.setAttribute(TODO_LIST_CHECKED_ATTRIBUTE, checked, item);
}
