// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import {
	LIST_INDENT_ATTRIBUTE,
	LIST_ITEM_MODEL,
	LIST_MODEL,
	LIST_TYPE_ATTRIBUTE,
	MAX_LIST_INDENT,
} from './constants.js';
import { normalizeListIndent, normalizeListType, type ListType } from './listconfig.js';

const TABLE_MODEL = 'table';
const TABLE_CELL_MODEL = 'tableCell';
const TABLE_CELL_SELECTED_ATTRIBUTE = 'tableCellSelected';

export function findListItemAtPosition(position: model.Position | null | undefined): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && current.name === LIST_ITEM_MODEL) return current;
		current = current.parent ?? null;
	}
	return null;
}

export function findParentList(item: model.Element | null | undefined): model.Element | null {
	const parent = item?.parent;
	return parent instanceof model.Element && parent.name === LIST_MODEL ? parent : null;
}

export function isListItem(item: unknown): item is model.Element {
	return item instanceof model.Element && item.name === LIST_ITEM_MODEL;
}

export function isListElement(item: unknown): item is model.Element {
	return item instanceof model.Element && item.name === LIST_MODEL;
}

export function getListItemType(item: model.Element): ListType {
	return normalizeListType(item.getAttribute(LIST_TYPE_ATTRIBUTE));
}

export function getListItemIndent(item: model.Element): number {
	return normalizeListIndent(item.getAttribute(LIST_INDENT_ATTRIBUTE));
}

export function getSelectedListBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const selectedTableCellBlocks = getSelectedTableCellListBlocks(document);
	if (selectedTableCellBlocks.length > 0) return selectedTableCellBlocks;

	const selectedElement = selection.getSelectedElement();
	if (selectedElement instanceof model.Element && document.schema.isObject(selectedElement)) {
		return [];
	}

	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			const block = blockAtPosition(document.schema, range.start, false);
			if (block && !seen.has(block)) {
				seen.add(block);
				blocks.push(block);
			}
			continue;
		}

		const startBlock = blockAtPosition(document.schema, range.start, false);
		const endBlock = blockAtPosition(document.schema, range.end, true) ?? startBlock;
		if (!startBlock || !endBlock) continue;
		if (startBlock.parent !== endBlock.parent) {
			for (const block of collectSelectedBlocksAcrossParents(document.schema, range, startBlock, endBlock)) {
				if (!seen.has(block)) {
					seen.add(block);
					blocks.push(block);
				}
			}
			continue;
		}
		const parent = startBlock.parent;
		if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) continue;
		const startIndex = parent.getChildIndex(startBlock);
		const endIndex = parent.getChildIndex(endBlock);
		if (startIndex === null || endIndex === null) continue;
		for (let i = Math.min(startIndex, endIndex); i <= Math.max(startIndex, endIndex); i++) {
			const child = parent.getChild(i);
			if (child instanceof model.Element && isListConvertibleBlock(document.schema, child) && !seen.has(child)) {
				seen.add(child);
				blocks.push(child);
			}
		}
	}
	return blocks;
}

export function normalizeListContainer(writer: model.Writer, list: model.Element): boolean {
	let changed = false;
	if (list.childCount === 0) {
		writer.remove(list);
		return true;
	}
	let previousIndent = 0;
	let firstType: ListType | null = null;
	for (const child of [...list.getChildren()]) {
		if (!isListItem(child)) continue;
		const type = normalizeListType(
			child.getAttribute(LIST_TYPE_ATTRIBUTE) ?? list.getAttribute(LIST_TYPE_ATTRIBUTE),
		);
		const rawIndent = normalizeListIndent(child.getAttribute(LIST_INDENT_ATTRIBUTE));
		const indent = Math.min(rawIndent, previousIndent + 1, MAX_LIST_INDENT);
		firstType ??= type;
		if (child.getAttribute(LIST_TYPE_ATTRIBUTE) !== type) {
			writer.setAttribute(LIST_TYPE_ATTRIBUTE, type, child);
			changed = true;
		}
		if (child.getAttribute(LIST_INDENT_ATTRIBUTE) !== indent) {
			writer.setAttribute(LIST_INDENT_ATTRIBUTE, indent, child);
			changed = true;
		}
		previousIndent = indent;
	}
	if (firstType && list.getAttribute(LIST_TYPE_ATTRIBUTE) !== firstType) {
		writer.setAttribute(LIST_TYPE_ATTRIBUTE, firstType, list);
		changed = true;
	}
	return changed;
}

export function hasListRelatedPendingOperation(document: model.Document): boolean {
	for (const op of document.getPendingOperations() as Iterable<ListOperationLike>) {
		if (op.key === LIST_TYPE_ATTRIBUTE || op.key === LIST_INDENT_ATTRIBUTE) return true;
		if (isListRelatedPosition(op.position)) return true;
		if (isListRelatedPosition(op.sourcePosition)) return true;
		if (isListRelatedPosition(op.targetPosition)) return true;
		if (isListRelatedPosition(op.splitPosition)) return true;
		if (op.range && (isListRelatedPosition(op.range.start) || isListRelatedPosition(op.range.end))) return true;
	}
	return false;
}


function collectSelectedBlocksAcrossParents(
	schema: model.Schema,
	range: model.Range,
	startBlock: model.Element,
	endBlock: model.Element,
): model.Element[] {
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	const listItemSelection = isListItem(startBlock) || isListItem(endBlock);
	const isAllowedBlock = (block: model.Element): boolean =>
		listItemSelection ? isListItem(block) : isListConvertibleBlock(schema, block);
	const add = (block: model.Element | null): void => {
		if (!block || seen.has(block) || !isAllowedBlock(block)) return;
		seen.add(block);
		blocks.push(block);
	};

	add(startBlock);
	for (const item of range.getWalker()) {
		if (item.type !== 'elementStart') continue;
		if (item.item === startBlock || item.item === endBlock) continue;
		if (listItemSelection && isDescendantOfSelectedBlock(item.item, seen)) continue;
		add(item.item);
	}
	add(endBlock);
	return blocks;
}

function isDescendantOfSelectedBlock(item: model.Element, selected: Set<model.Element>): boolean {
	let parent = item.parent;
	while (parent) {
		if (parent instanceof model.Element && selected.has(parent)) return true;
		parent = parent.parent ?? null;
	}
	return false;
}

function blockAtPosition(
	schema: model.Schema,
	position: model.Position,
	preferPrevious: boolean,
): model.Element | null {
	const listItem = findListItemAtPosition(position);
	if (listItem) return listItem;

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
		return adjacent instanceof model.Element && isListConvertibleBlock(schema, adjacent) ? adjacent : null;
	}
	if (parent instanceof model.Element && parent.name === LIST_MODEL) {
		const adjacent = preferPrevious
			? (position.nodeBefore ?? position.nodeAfter)
			: (position.nodeAfter ?? position.nodeBefore);
		return adjacent instanceof model.Element && isListConvertibleBlock(schema, adjacent) ? adjacent : null;
	}
	let block: model.Element | null = parent instanceof model.Element ? parent : null;
	while (block) {
		if (isListConvertibleBlock(schema, block)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function isListConvertibleBlock(schema: model.Schema, block: model.Element): boolean {
	return block.name === LIST_ITEM_MODEL || (schema.isBlock(block) && schema.checkChild(block, '$text'));
}

function getSelectedTableCellListBlocks(document: model.Document): model.Element[] {
	const root = document.getRoot('main');
	if (!root) return [];
	const out: model.Element[] = [];
	const seen = new Set<model.Element>();

	for (const table of collectTables(root)) {
		for (const cell of collectSelectedCells(table)) {
			for (const block of collectListBlocksInTableCell(document.schema, cell)) {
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

function collectListBlocksInTableCell(schema: model.Schema, cell: model.Element): model.Element[] {
	const out: model.Element[] = [];
	for (const child of cell.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (child.name === LIST_MODEL) {
			for (const item of child.getChildren()) {
				if (item instanceof model.Element && isListConvertibleBlock(schema, item)) out.push(item);
			}
			continue;
		}
		if (isListConvertibleBlock(schema, child)) out.push(child);
	}
	return out;
}

function isListRelatedPosition(position: unknown): boolean {
	if (!(position instanceof model.Position)) return false;
	let parent: model.Element | model.DocumentFragment | null;
	try {
		parent = position.parent;
	} catch {
		return false;
	}
	while (parent) {
		if (parent instanceof model.Element && (parent.name === LIST_MODEL || parent.name === LIST_ITEM_MODEL))
			return true;
		parent = parent.parent ?? null;
	}
	return false;
}

type ListOperationLike = {
	readonly key?: string;
	readonly position?: model.Position;
	readonly sourcePosition?: model.Position;
	readonly targetPosition?: model.Position;
	readonly splitPosition?: model.Position;
	readonly range?: model.Range;
};
