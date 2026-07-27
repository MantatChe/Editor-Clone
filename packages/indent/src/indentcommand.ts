// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { INDENT_ATTRIBUTE } from './constants.js';
import { effectiveIndentMax, normalizeIndentLevel, readIndentConfig } from './indentconfig.js';

// List-related constants (mirrored from @editor-clone/list to avoid a package dependency).
const LIST_ITEM_MODEL = 'listItem';
const LIST_INDENT_ATTRIBUTE = 'listIndent';
const MAX_LIST_INDENT = 7;
const TABLE_MODEL = 'table';
const TABLE_CELL_MODEL = 'tableCell';
const TABLE_CELL_SELECTED_ATTRIBUTE = 'tableCellSelected';

export type IndentCommandDirection = 'increase' | 'decrease';

/** Increases or decreases block indentation on selected paragraphs/headings. */
export default class IndentCommand extends Command {
	private readonly _direction: IndentCommandDirection;

	constructor(direction: IndentCommandDirection) {
		super();
		this._direction = direction;
	}

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		const config = readIndentConfig(editor);
		const maximum = effectiveIndentMax(editor, config);

		editor.model.change(writer => {
			const blocks = getSelectedIndentableBlocks(editor.model, editor.model.selection);
			let last: model.Element | null = null;
			for (const block of blocks) {
				if (block.name === LIST_ITEM_MODEL) {
					// Delegate to list nesting for list items.
					const currentListIndent = normalizeListIndentValue(block.getAttribute(LIST_INDENT_ATTRIBUTE));
					if (this._direction === 'increase' && !canIncreaseListIndent(block, currentListIndent)) continue;
					const nextListIndent =
						this._direction === 'increase'
							? Math.min(MAX_LIST_INDENT, currentListIndent + 1)
							: Math.max(0, currentListIndent - 1);
					if (nextListIndent !== currentListIndent) {
						writer.setAttribute(LIST_INDENT_ATTRIBUTE, nextListIndent, block);
						last = block;
					}
				} else {
					// CSS indent for non-list blocks.
					const current = normalizeIndentLevel(block.getAttribute(INDENT_ATTRIBUTE), config);
					const next =
						this._direction === 'increase' ? Math.min(maximum, current + 1) : Math.max(0, current - 1);
					if (next === current) continue;
					if (next <= 0) writer.removeAttribute(INDENT_ATTRIBUTE, block);
					else writer.setAttribute(INDENT_ATTRIBUTE, next, block);
					last = block;
				}
			}
			if (last) {
				const offset = Math.min(
					editor.model.selection.getLastPosition()?.offset ?? last.maxOffset,
					last.maxOffset,
				);
				writer.setSelection(writer.createPositionAt(last, offset));
			}
		});
		editor.editing?.forceRender();
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const config = readIndentConfig(editor);
		const maximum = effectiveIndentMax(editor, config);
		return getSelectedIndentableBlocks(editor.model, editor.model.selection).some(block => {
			if (block.name === LIST_ITEM_MODEL) {
				const listLevel = normalizeListIndentValue(block.getAttribute(LIST_INDENT_ATTRIBUTE));
				return this._direction === 'increase' ? canIncreaseListIndent(block, listLevel) : listLevel > 0;
			}
			const level = normalizeIndentLevel(block.getAttribute(INDENT_ATTRIBUTE), config);
			return this._direction === 'increase' ? level < maximum : level > 0;
		});
	}

	protected _getValue(): number {
		const editor = this.editor;
		if (!editor) return 0;
		const config = readIndentConfig(editor);
		const block = getSelectedIndentableBlocks(editor.model, editor.model.selection)[0];
		return normalizeIndentLevel(block?.getAttribute(INDENT_ATTRIBUTE), config);
	}
}

export function getSelectedIndentableBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const selectedTableCellBlocks = getSelectedTableCellIndentableBlocks(document);
	if (selectedTableCellBlocks.length > 0) return selectedTableCellBlocks;

	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			const block = indentableBlockAtPosition(document.schema, range.start, false);
			if (block && !seen.has(block)) {
				seen.add(block);
				blocks.push(block);
			}
			continue;
		}

		for (const block of getIndentableBlocksInRange(document.schema, range)) {
			if (seen.has(block)) continue;
			seen.add(block);
			blocks.push(block);
		}
	}

	return blocks;
}

function indentableBlockAtPosition(
	schema: model.Schema,
	position: model.Position,
	preferPrevious: boolean,
): model.Element | null {
	const block = blockAtPosition(schema, position, preferPrevious);
	return block && isIndentableBlock(schema, block) ? block : null;
}

function blockAtPosition(
	schema: model.Schema,
	position: model.Position,
	preferPrevious: boolean,
): model.Element | null {
	let parent: model.Element | model.DocumentFragment | null;
	try {
		parent = position.parent;
	} catch {
		return null;
	}
	if (parent instanceof model.RootElement) {
		const adjacent = preferPrevious
			? (position.nodeBefore ?? position.nodeAfter)
			: (position.nodeAfter ?? position.nodeBefore);
		return adjacent instanceof model.Element && schema.isBlock(adjacent) ? adjacent : null;
	}
	let block: model.Element | null = parent instanceof model.Element ? parent : null;
	while (block) {
		if (schema.isBlock(block)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function isIndentableBlock(schema: model.Schema, block: model.Element): boolean {
	// A block is indentable if it supports the CSS indent attribute OR is a list item.
	return schema.isBlock(block) && (schema.checkAttribute(block, INDENT_ATTRIBUTE) || block.name === LIST_ITEM_MODEL);
}

function getIndentableBlocksInRange(schema: model.Schema, range: model.Range): model.Element[] {
	const root = range.root;
	const startIndex = topLevelIndexAt(range.start, false);
	const endIndex = topLevelIndexAt(range.end, true);
	if (startIndex === null || endIndex === null) return [];

	const blocks: model.Element[] = [];
	for (let index = Math.min(startIndex, endIndex); index <= Math.max(startIndex, endIndex); index++) {
		const child = root.getChild(index);
		if (!(child instanceof model.Element)) continue;
		if (!elementIntersectsRange(child, range)) continue;

		if (isIndentableBlock(schema, child)) {
			blocks.push(child);
			continue;
		}

		if (child.name === 'list') {
			for (const listChild of child.getChildren()) {
				if (
					listChild instanceof model.Element &&
					listChild.name === LIST_ITEM_MODEL &&
					elementIntersectsRange(listChild, range) &&
					isIndentableBlock(schema, listChild)
				) {
					blocks.push(listChild);
				}
			}
		}
	}
	return blocks;
}

function getSelectedTableCellIndentableBlocks(document: model.Document): model.Element[] {
	const root = document.getRoot('main');
	if (!root) return [];
	const out: model.Element[] = [];
	const seen = new Set<model.Element>();

	for (const table of collectTables(root)) {
		for (const cell of collectSelectedCells(table)) {
			for (const block of collectIndentableBlocksInTableCell(document.schema, cell)) {
				if (seen.has(block)) continue;
				seen.add(block);
				out.push(block);
			}
		}
	}

	return out;
}

function collectTables(parent: model.Element | model.DocumentFragment): model.Element[] {
	const out: model.Element[] = [];
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (child.name === TABLE_MODEL) out.push(child);
		out.push(...collectTables(child));
	}
	return out;
}

function collectSelectedCells(table: model.Element): model.Element[] {
	const out: model.Element[] = [];
	for (const row of table.getChildren()) {
		if (!(row instanceof model.Element)) continue;
		for (const cell of row.getChildren()) {
			if (
				cell instanceof model.Element &&
				cell.name === TABLE_CELL_MODEL &&
				cell.getAttribute(TABLE_CELL_SELECTED_ATTRIBUTE) === true
			) {
				out.push(cell);
			}
		}
	}
	return out;
}

function collectIndentableBlocksInTableCell(schema: model.Schema, cell: model.Element): model.Element[] {
	const out: model.Element[] = [];
	for (const child of cell.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (isIndentableBlock(schema, child)) {
			out.push(child);
			continue;
		}
		if (child.name === 'list') {
			for (const listChild of child.getChildren()) {
				if (listChild instanceof model.Element && isIndentableBlock(schema, listChild)) out.push(listChild);
			}
		}
	}
	return out;
}

function topLevelIndexAt(position: model.Position, preferPrevious: boolean): number | null {
	const root = position.root;
	let offset = position.path[0];
	if (offset === undefined) return null;
	if (preferPrevious) {
		const parent = position.parent;
		if (parent === root && position.offset > 0 && position.nodeAfter) {
			offset = position.offset - 1;
		}
	}
	try {
		const index = root.offsetToIndex(offset);
		return Math.min(Math.max(0, index), Math.max(0, root.childCount - 1));
	} catch {
		return null;
	}
}

function elementIntersectsRange(element: model.Element, range: model.Range): boolean {
	if (!element.parent) return false;
	const elementRange = model.Range.createOn(element);
	return range.start.isBefore(elementRange.end) && range.end.isAfter(elementRange.start);
}

function canIncreaseListIndent(
	item: model.Element,
	currentIndent = normalizeListIndentValue(item.getAttribute(LIST_INDENT_ATTRIBUTE)),
): boolean {
	if (currentIndent >= MAX_LIST_INDENT) return false;
	const parent = item.parent;
	if (!(parent instanceof model.Element)) return false;
	const index = parent.getChildIndex(item);
	if (index === null || index <= 0) return false;
	const previous = parent.getChild(index - 1);
	return previous instanceof model.Element && previous.name === LIST_ITEM_MODEL;
}

function normalizeListIndentValue(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}
