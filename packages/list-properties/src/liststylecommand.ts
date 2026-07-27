// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BULLETED_LIST, getListItemType, isListItem, NUMBERED_LIST, type ListType } from '@editor-clone/list';
import { DECIMAL_LIST_STYLE, DEFAULT_LIST_STYLE_VALUE, DISC_LIST_STYLE, LIST_STYLE_ATTRIBUTE } from './constants.js';
import { isListStyleCompatibleWithType, normalizeListStyle, type ListStyleValue } from './liststyleconfig.js';
import { getSelectedLists } from './listselection.js';

export interface ListStyleCommandExecuteOptions {
	readonly value?: unknown;
}

/** Applies/removes marker style on the selected list container(s). */
export default class ListStyleCommand extends Command {
	override execute(options: ListStyleCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const style = options.value === DEFAULT_LIST_STYLE_VALUE ? null : normalizeListStyle(options.value);
		editor.model.change(writer => {
			for (const list of getSelectedLists(editor.model)) {
				if (style && !isStyleCompatibleWithList(style, list)) continue;
				if (style) writer.setAttribute(LIST_STYLE_ATTRIBUTE, style, list);
				else writer.removeAttribute(LIST_STYLE_ATTRIBUTE, list);
			}
		});
		editor.editing.forceRender();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		return editor ? getSelectedLists(editor.model).length > 0 : false;
	}

	protected _getValue(): string {
		const editor = this.editor;
		if (!editor) return DEFAULT_LIST_STYLE_VALUE;
		const lists = getSelectedLists(editor.model);
		if (lists.length === 0) return DEFAULT_LIST_STYLE_VALUE;
		const first = getCompatibleStyle(lists[0]!) ?? getNativeDefaultStyle(lists[0]!);
		return lists.every(list => (getCompatibleStyle(list) ?? getNativeDefaultStyle(list)) === first)
			? first
			: DEFAULT_LIST_STYLE_VALUE;
	}
}

function getCompatibleStyle(list: model.Element): ListStyleValue | null {
	const style = normalizeListStyle(list.getAttribute(LIST_STYLE_ATTRIBUTE));
	return style && isStyleCompatibleWithList(style, list) ? style : null;
}

function isStyleCompatibleWithList(style: ListStyleValue, list: model.Element): boolean {
	const type = getListType(list);
	return isListStyleCompatibleWithType(style, type);
}

function getListType(list: model.Element): ListType {
	for (const child of list.getChildren()) {
		if (isListItem(child)) return getListItemType(child);
	}
	return list.getAttribute('listType') === NUMBERED_LIST ? NUMBERED_LIST : BULLETED_LIST;
}

function getNativeDefaultStyle(list: model.Element): ListStyleValue {
	return getListType(list) === NUMBERED_LIST ? DECIMAL_LIST_STYLE : DISC_LIST_STYLE;
}
