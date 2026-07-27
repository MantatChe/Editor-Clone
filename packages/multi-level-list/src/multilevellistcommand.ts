// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getSelectedNumberedLists } from '@editor-clone/list-properties';
import { LIST_LEGAL_STYLE_ATTRIBUTE } from './constants.js';

export interface MultiLevelListCommandExecuteOptions {
	readonly value?: unknown;
}

/** Toggle command for legal-style hierarchical numbering. */
export default class MultiLevelListCommand extends Command {
	override execute(options: MultiLevelListCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const lists = getSelectedNumberedLists(editor.model);
		if (lists.length === 0) return;
		const value = options.value === undefined ? !lists.every(isLegalList) : Boolean(options.value);
		editor.model.change(writer => {
			for (const list of lists) {
				if (value) writer.setAttribute(LIST_LEGAL_STYLE_ATTRIBUTE, true, list);
				else writer.removeAttribute(LIST_LEGAL_STYLE_ATTRIBUTE, list);
			}
		});
		editor.editing.forceRender();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		return editor ? getSelectedNumberedLists(editor.model).length > 0 : false;
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		const lists = editor ? getSelectedNumberedLists(editor.model) : [];
		return lists.length > 0 && lists.every(isLegalList);
	}
}

function isLegalList(list: model.Element): boolean {
	return list.getAttribute(LIST_LEGAL_STYLE_ATTRIBUTE) === true;
}
