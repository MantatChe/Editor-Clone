// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getListItemIndent, getListItemType, isListItem, NUMBERED_LIST } from '@editor-clone/list';
import { LIST_REVERSED_ATTRIBUTE, LIST_START_ATTRIBUTE, LIST_STYLE_ATTRIBUTE } from './constants.js';
import {
	DEFAULT_LIST_START,
	normalizeListReversed,
	normalizeListStart,
	normalizeListStartForStyle,
	type ListPropertiesValue,
} from './listpropertiesconfig.js';
import { getSelectedLists } from './listselection.js';

export interface ListPropertiesCommandExecuteOptions {
	readonly start?: unknown;
	readonly reversed?: unknown;
	readonly forceValue?: unknown;
	readonly clearStart?: boolean;
}

/** Applies numbered-list `start` and `reversed` attributes. */
export default class ListPropertiesCommand extends Command {
	constructor(private readonly _options: { readonly toggleReversedWhenEmpty?: boolean } = {}) {
		super();
	}

	override execute(options: ListPropertiesCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const hasStart = options.clearStart || options.start !== undefined;
		const forcedReversed = typeof options.forceValue === 'boolean' ? options.forceValue : null;
		const hasReversed = forcedReversed !== null || options.reversed !== undefined;
		const reversed = forcedReversed ?? normalizeListReversed(options.reversed);

		editor.model.change(writer => {
			for (const list of getSelectedNumberedLists(editor.model)) {
				const nextReversed =
					hasReversed ? reversed : this._options.toggleReversedWhenEmpty ? !isReversed(list) : isReversed(list);
				if (hasStart) {
					if (options.clearStart) writer.removeAttribute(LIST_START_ATTRIBUTE, list);
					else {
						const nextStart = normalizeListStartForStyle(options.start, list.getAttribute(LIST_STYLE_ATTRIBUTE));
						if (nextStart !== null) {
							writer.setAttribute(
								LIST_START_ATTRIBUTE,
								toStoredStartForBrowser(list, nextStart, nextReversed),
								list,
							);
						}
					}
				} else if (hasReversed || this._options.toggleReversedWhenEmpty) {
					const currentDisplayStart = readDisplayStart(list);
					if (currentDisplayStart !== null) {
						writer.setAttribute(
							LIST_START_ATTRIBUTE,
							toStoredStartForBrowser(list, currentDisplayStart, nextReversed),
							list,
						);
					}
				}
				if (hasReversed || this._options.toggleReversedWhenEmpty) {
					if (nextReversed) writer.setAttribute(LIST_REVERSED_ATTRIBUTE, true, list);
					else writer.removeAttribute(LIST_REVERSED_ATTRIBUTE, list);
				}
			}
		});
		editor.editing.forceRender();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		return editor ? getSelectedNumberedLists(editor.model).length > 0 : false;
	}

	protected _getValue(): ListPropertiesValue {
		const editor = this.editor;
		const lists = editor ? getSelectedNumberedLists(editor.model) : [];
		if (lists.length === 0) return { start: null, reversed: false };
		const first = readValue(lists[0]!);
		return lists.every(list => sameValue(readValue(list), first)) ? first : { start: null, reversed: false };
	}
}

export function getSelectedNumberedLists(document: model.Document): model.Element[] {
	return getSelectedLists(document).filter(isNumberedList);
}

function isNumberedList(list: model.Element): boolean {
	for (const child of list.getChildren()) {
		if (isListItem(child)) return getListItemType(child) === NUMBERED_LIST;
	}
	return list.getAttribute('listType') === NUMBERED_LIST;
}

function readValue(list: model.Element): ListPropertiesValue {
	return {
		start: readDisplayStart(list),
		reversed: isReversed(list),
	};
}

function sameValue(a: ListPropertiesValue, b: ListPropertiesValue): boolean {
	return a.start === b.start && a.reversed === b.reversed;
}

function isReversed(list: model.Element): boolean {
	return list.getAttribute(LIST_REVERSED_ATTRIBUTE) === true;
}

function readDisplayStart(list: model.Element): number | null {
	const storedStart = normalizeListStart(list.getAttribute(LIST_START_ATTRIBUTE));
	if (storedStart === null) return null;
	if (!isReversed(list)) return storedStart;
	return Math.max(DEFAULT_LIST_START, storedStart - directNumberedItemCount(list) + 1);
}

function toStoredStartForBrowser(list: model.Element, displayStart: number, reversed: boolean): number {
	return reversed ? displayStart + directNumberedItemCount(list) - 1 : displayStart;
}

function directNumberedItemCount(list: model.Element): number {
	let count = 0;
	for (const child of list.getChildren()) {
		if (isListItem(child) && getListItemIndent(child) === 0 && getListItemType(child) === NUMBERED_LIST) {
			count++;
		}
	}
	return Math.max(1, count);
}
