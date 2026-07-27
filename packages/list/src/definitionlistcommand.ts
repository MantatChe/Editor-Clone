// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	DEFINITION_DESCRIPTION_MODEL,
	DEFINITION_LIST_MODEL,
	DEFINITION_TERM_MODEL,
} from './constants.js';

export interface InsertDefinitionListCommandOptions {
	readonly term?: string;
	readonly description?: string;
}

/** Inserts a semantic definition list without consuming the current block. */
export class InsertDefinitionListCommand extends Command {
	override execute(options: InsertDefinitionListCommandOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const insertion = findDefinitionListInsertion(editor.model, editor.model.selection, writer);
			if (!insertion || !editor.model.schema.checkChild(insertion.parent, DEFINITION_LIST_MODEL)) return;
			const list = writer.createElement(DEFINITION_LIST_MODEL);
			const term = writer.createElement(DEFINITION_TERM_MODEL);
			const description = writer.createElement(DEFINITION_DESCRIPTION_MODEL);
			writer.insert(list, insertion.parent, insertion.offset);
			writer.insert(term, list, 0);
			writer.insert(description, list, 1);
			if (options.term) writer.insertText(options.term, {}, term, 0);
			if (options.description) writer.insertText(options.description, {}, description, 0);
			writer.setSelection(writer.createPositionAt(description, 'end'));
		});
		editor.editing.forceRender();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		return !!editor && !!findDefinitionListInsertion(editor.model, editor.model.selection, null);
	}
}

/** Toggles selected root blocks into or out of a definition list. */
export class DefinitionListCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const enclosing = findEnclosingDefinitionList(editor.model.selection.getFirstPosition());
			if (enclosing) {
				unwrapDefinitionList(writer, enclosing);
				return;
			}
			const blocks = selectedSiblingBlocks(editor.model, editor.model.selection);
			if (blocks.length === 0) return;
			wrapBlocksAsDefinitionList(writer, blocks);
		});
		editor.editing.forceRender();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return (
			!!findEnclosingDefinitionList(editor.model.selection.getFirstPosition()) ||
			selectedSiblingBlocks(editor.model, editor.model.selection).length > 0
		);
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		return !!editor && !!findEnclosingDefinitionList(editor.model.selection.getFirstPosition());
	}
}

export function findEnclosingDefinitionList(
	position: model.Position | null | undefined,
): model.Element | null {
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position?.parent ?? null;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && current.name === DEFINITION_LIST_MODEL) return current;
		current = current.parent ?? null;
	}
	return null;
}

function findDefinitionListInsertion(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer | null,
): model.Position | null {
	const root = document.getRoot('main');
	if (!root) return null;
	const position = selection.getFirstPosition();
	if (!position) {
		return writer ? writer.createPositionAt(root, 'end') : model.Position.fromParentAndOffset(root, root.maxOffset);
	}
	let top: model.Element | null = position.parent instanceof model.Element ? position.parent : null;
	while (top?.parent && !(top.parent instanceof model.RootElement)) {
		top = top.parent instanceof model.Element ? top.parent : null;
	}
	if (top?.parent === root) {
		const offset = top.startOffset ?? root.maxOffset;
		return writer ? writer.createPositionAt(root, offset) : model.Position.fromParentAndOffset(root, offset);
	}
	return writer ? writer.createPositionAt(root, 'end') : model.Position.fromParentAndOffset(root, root.maxOffset);
}

function selectedSiblingBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const position = selection.getFirstPosition();
	if (!position) return [];
	let first = nearestRootBlock(position);
	if (!first?.parent || !document.schema.checkChild(first.parent, DEFINITION_LIST_MODEL)) return [];
	if (selection.isCollapsed) return [first];
	const end = selection.getLastPosition();
	const last = end ? nearestRootBlock(end) ?? first : first;
	if (last.parent !== first.parent) return [first];
	const parent = first.parent;
	const startIndex = parent.getChildIndex(first);
	const endIndex = parent.getChildIndex(last);
	if (startIndex === null || endIndex === null) return [first];
	const blocks: model.Element[] = [];
	for (let index = Math.min(startIndex, endIndex); index <= Math.max(startIndex, endIndex); index++) {
		const child = parent.getChild(index);
		if (child instanceof model.Element && document.schema.isBlock(child)) blocks.push(child);
	}
	return blocks;
}

function nearestRootBlock(position: model.Position): model.Element | null {
	let current = position.parent instanceof model.Element ? position.parent : null;
	while (current?.parent && !(current.parent instanceof model.RootElement)) {
		current = current.parent instanceof model.Element ? current.parent : null;
	}
	return current;
}

function wrapBlocksAsDefinitionList(writer: model.Writer, blocks: readonly model.Element[]): void {
	const first = blocks[0];
	const parent = first?.parent;
	if (!first || !parent) return;
	const offset = first.startOffset ?? 0;
	const list = writer.createElement(DEFINITION_LIST_MODEL);
	writer.insert(list, parent, offset);
	let lastItem: model.Element | null = null;
	for (let index = 0; index < blocks.length; index++) {
		const block = blocks[index]!;
		if (!block.parent) continue;
		const item = writer.createElement(index % 2 === 0 ? DEFINITION_TERM_MODEL : DEFINITION_DESCRIPTION_MODEL);
		writer.insert(item, list, 'end');
		while (block.childCount > 0) {
			const child = block.getChild(0);
			if (!child) break;
			writer.move(writer.createRangeOn(child), writer.createPositionAt(item, 'end'));
		}
		writer.remove(block);
		lastItem = item;
	}
	if (list.childCount === 1) {
		const description = writer.createElement(DEFINITION_DESCRIPTION_MODEL);
		writer.insert(description, list, 'end');
		lastItem = description;
	}
	if (lastItem) writer.setSelection(writer.createPositionAt(lastItem, 'end'));
}

function unwrapDefinitionList(writer: model.Writer, list: model.Element): void {
	const parent = list.parent;
	if (!parent) return;
	let offset = list.startOffset ?? 0;
	let firstParagraph: model.Element | null = null;
	while (list.childCount > 0) {
		const item = list.getChild(0);
		if (!(item instanceof model.Element)) break;
		const paragraph = writer.createElement('paragraph');
		writer.insert(paragraph, parent, offset++);
		while (item.childCount > 0) {
			const child = item.getChild(0);
			if (!child) break;
			writer.move(writer.createRangeOn(child), writer.createPositionAt(paragraph, 'end'));
		}
		writer.remove(item);
		firstParagraph ??= paragraph;
	}
	writer.remove(list);
	if (firstParagraph) writer.setSelection(writer.createPositionAt(firstParagraph, 0));
}
