// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import { NUMBERED_LIST, type ListType } from '@editor-clone/list';
import { LIST_REVERSED_ATTRIBUTE, LIST_START_ATTRIBUTE } from './constants.js';
import { normalizeListReversed, normalizeListStart } from './listpropertiesconfig.js';

export function readListPropertiesFromViewElement(element: view.ViewElement, type: ListType): Record<string, unknown> {
	if (type !== NUMBERED_LIST) return {};
	const attrs: Record<string, unknown> = {};
	const start = normalizeListStart(element.getAttribute('start')) ?? readFirstListItemValue(element);
	if (start !== null) attrs[LIST_START_ATTRIBUTE] = start;
	if (element.hasAttribute('reversed')) attrs[LIST_REVERSED_ATTRIBUTE] = true;
	return attrs;
}

function readFirstListItemValue(list: view.ViewElement): number | null {
	for (const child of list.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name !== 'li') continue;
		return normalizeListStart(child.getAttribute('value'));
	}
	return null;
}

export function writeListStartToViewElement(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	value: unknown,
	type: ListType,
): void {
	const start = normalizeListStart(value);
	if (type === NUMBERED_LIST && start !== null) writer.setAttribute(element, 'start', String(start));
	else writer.removeAttribute(element, 'start');
}

export function writeListReversedToViewElement(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	value: unknown,
	type: ListType,
): void {
	if (type === NUMBERED_LIST && normalizeListReversed(value)) writer.setAttribute(element, 'reversed', 'reversed');
	else writer.removeAttribute(element, 'reversed');
}
