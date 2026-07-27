// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BULLETED_LIST, getSelectedListBlocks, isListItem, unwrapListItems, wrapOrRetypeBlocks } from '@editor-clone/list';
import { TODO_LIST_CHECKED_ATTRIBUTE } from './constants.js';
import { isTodoListItem, setTodoChecked } from './todolistutils.js';

/** Toggle command for checkbox-prefixed to-do lists. */
export default class TodoListCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		let wasActiveBeforeExecute = false;

		editor.model.change(writer => {
			const blocks = getSelectedListBlocks(editor.model, editor.model.selection);
			if (blocks.length === 0) return;
			const allSelectedTodoItems = blocks.every(isTodoListItem);
			wasActiveBeforeExecute = allSelectedTodoItems;

			const affected = allSelectedTodoItems
				? this._unwrapTodoItems(writer, blocks.filter(isTodoListItem))
				: this._wrapOrConvertToTodoItems(writer, blocks);
			const firstAffected = affected[0];
			const focus = affected[affected.length - 1];
			if (firstAffected?.parent && focus?.parent && affected.length > 1) {
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(firstAffected, 0),
						writer.createPositionAt(focus, 'end'),
					),
				);
			} else if (focus?.parent) {
				writer.setSelection(
					writer.createPositionAt(
						focus,
						Math.min(
							focus.maxOffset,
							safePositionOffset(editor.model.selection.getLastPosition(), focus.maxOffset),
						),
					),
				);
			}
		});

		editor.editing.forceRender();
		this.set('value', !wasActiveBeforeExecute);
		this.set('isEnabled', true);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedListBlocks(editor.model, editor.model.selection).length > 0;
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const blocks = getSelectedListBlocks(editor.model, editor.model.selection);
		return blocks.length > 0 && blocks.every(isTodoListItem);
	}

	private _wrapOrConvertToTodoItems(writer: model.Writer, blocks: model.Element[]): model.Element[] {
		const affected = wrapOrRetypeBlocks(writer, blocks, BULLETED_LIST);
		const all = uniqueElements([...blocks.filter(isListItem), ...affected.filter(isListItem)]);
		for (const item of all) {
			if (!item.parent) continue;
			setTodoChecked(writer, item, false);
		}
		return all.length > 0 ? all : affected;
	}

	private _unwrapTodoItems(writer: model.Writer, items: model.Element[]): model.Element[] {
		const blocks = unwrapListItems(writer, items, true);
		for (const block of blocks) {
			if (block.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE))
				writer.removeAttribute(TODO_LIST_CHECKED_ATTRIBUTE, block);
		}
		return blocks;
	}
}

function uniqueElements(items: model.Element[]): model.Element[] {
	const out: model.Element[] = [];
	const seen = new Set<model.Element>();
	for (const item of items) {
		if (seen.has(item)) continue;
		seen.add(item);
		out.push(item);
	}
	return out;
}

function safePositionOffset(position: model.Position | null | undefined, fallback: number): number {
	if (!position) return fallback;
	try {
		return position.offset;
	} catch {
		return fallback;
	}
}
