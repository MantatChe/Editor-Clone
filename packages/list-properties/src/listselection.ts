// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	findListItemAtPosition,
	findParentList,
	getSelectedListBlocks,
	isListElement,
	isListItem,
} from '@editor-clone/list';

const TODO_LIST_CHECKED_ATTRIBUTE = 'todoListChecked';

/** Return selected list containers, excluding checkbox-backed todo lists. */
export function getSelectedLists(document: model.Document): model.Element[] {
	const lists: model.Element[] = [];
	const seen = new Set<model.Element>();
	const add = (list: model.Element | null | undefined) => {
		if (!list || seen.has(list) || isTodoList(list)) return;
		seen.add(list);
		lists.push(list);
	};

	for (const block of getSelectedListBlocks(document, document.selection)) {
		if (isListElement(block)) add(block);
		else if (isListItem(block)) add(findParentList(block));
	}

	if (lists.length === 0) {
		add(findParentList(findListItemAtPosition(document.selection.getFirstPosition())));
	}
	return lists;
}

export function isTodoList(list: model.Element): boolean {
	if (list.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE)) return true;
	return [...list.getChildren()].some(
		child => child instanceof model.Element && child.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE),
	);
}
