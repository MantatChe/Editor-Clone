// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	DEFAULT_LIST_INDENT,
	LIST_INDENT_ATTRIBUTE,
	LIST_ITEM_MODEL,
	LIST_MODEL,
	LIST_TYPE_ATTRIBUTE,
} from './constants.js';
import { normalizeListType, type ListType } from './listconfig.js';
import { findParentList, getListItemType, getSelectedListBlocks, isListItem } from './listutils.js';

const HTML_CLASSES_ATTRIBUTE = 'htmlClasses';
const HTML_ATTRIBUTES_ATTRIBUTE = 'htmlAttributes';
const LEGAL_LIST_STYLE_ATTRIBUTE = 'listLegalStyle';
const BLOCK_DIRECTION_ATTRIBUTE = 'blockDirection';

/** Toggle command for one list type. */
export default class ListCommand extends Command {
	private readonly _type: ListType;

	constructor(type: ListType) {
		super();
		this._type = normalizeListType(type);
	}

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;
		let wasActiveBeforeExecute = false;
		editor.model.change(writer => {
			const blocks = getSelectedListBlocks(editor.model, editor.model.selection);
			if (blocks.length === 0) return;
			const allSelectedListItemsOfType = blocks.every(
				block => isListItem(block) && getListItemType(block) === this._type,
			);
			wasActiveBeforeExecute = allSelectedListItemsOfType;
			const affected = allSelectedListItemsOfType
				? clearLegalListStyle(writer, blocks.filter(isListItem)) ??
					unwrapListItems(writer, blocks.filter(isListItem))
				: wrapOrRetypeBlocks(writer, blocks, this._type, editor.model.selection);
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
		this.editor?.editing.forceRender();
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
		return blocks.length > 0 && blocks.every(block => isListItem(block) && getListItemType(block) === this._type);
	}
}

function clearLegalListStyle(writer: model.Writer, items: model.Element[]): model.Element[] | null {
	const lists = new Set<model.Element>();
	for (const item of items) {
		const list = findParentList(item);
		if (list?.hasAttribute(LEGAL_LIST_STYLE_ATTRIBUTE)) lists.add(list);
	}
	if (lists.size === 0) return null;
	for (const list of lists) writer.removeAttribute(LEGAL_LIST_STYLE_ATTRIBUTE, list);
	return items;
}

export function wrapOrRetypeBlocks(
	writer: model.Writer,
	blocks: model.Element[],
	type: ListType,
	selection?: model.Selection,
): model.Element[] {
	const affected: model.Element[] = [];
	let pendingBlocks: model.Element[] = [];
	let pendingParent: model.Element | model.DocumentFragment | null = null;
	const flush = () => {
		if (pendingBlocks.length === 0) return;
		affected.push(...wrapRootBlocks(writer, pendingBlocks, type, selection));
		pendingBlocks = [];
		pendingParent = null;
	};
	const queueBlock = (block: model.Element) => {
		if (pendingParent && block.parent !== pendingParent) flush();
		pendingParent = block.parent ?? null;
		pendingBlocks.push(block);
	};

	for (const block of blocks) {
		if (block.name === LIST_ITEM_MODEL) {
			flush();
			const list = findParentList(block);
			const previousType = list ? normalizeListType(list.getAttribute(LIST_TYPE_ATTRIBUTE)) : null;
			writer.setAttribute(LIST_TYPE_ATTRIBUTE, type, block);
			writer.setAttribute(LIST_INDENT_ATTRIBUTE, normalizeIndentAttr(block), block);
			if (list) {
				writer.setAttribute(LIST_TYPE_ATTRIBUTE, type, list);
				if (previousType && previousType !== type && list.hasAttribute(HTML_CLASSES_ATTRIBUTE)) {
					writer.removeAttribute(HTML_CLASSES_ATTRIBUTE, list);
				}
			}
			affected.push(block);
		} else if (canWrapBlockInList(writer.model.schema, block)) {
			queueBlock(block);
		} else {
			flush();
		}
	}
	flush();
	return affected;
}

function canWrapBlockInList(schema: model.Schema, block: model.Element): boolean {
	return !!block.parent && schema.checkChild(block.parent, LIST_MODEL);
}

export function unwrapListItems(writer: model.Writer, items: model.Element[], wholeList = false): model.Element[] {
	const paragraphs: model.Element[] = [];
	const selected = wholeList ? collectWholeListItems(items) : uniqueAttachedListItems(items);

	for (const item of selected) {
		if (!item.parent) continue;
		paragraphs.push(...unwrapListItemInDocumentOrder(writer, item));
	}

	return paragraphs;
}


function uniqueAttachedListItems(items: model.Element[]): model.Element[] {
	const out: model.Element[] = [];
	const seen = new Set<model.Element>();
	for (const item of items) {
		if (!isListItem(item) || !item.parent || seen.has(item)) continue;
		seen.add(item);
		out.push(item);
	}
	return out;
}

function collectWholeListItems(items: model.Element[]): model.Element[] {
	const out: model.Element[] = [];
	const seen = new Set<model.Element>();
	for (const item of items) {
		const list = findParentList(item);
		if (!list) continue;
		for (const child of [...list.getChildren()]) {
			if (!isListItem(child) || seen.has(child)) continue;
			seen.add(child);
			out.push(child);
		}
	}
	return out;
}

function unwrapListItemInDocumentOrder(writer: model.Writer, item: model.Element): model.Element[] {
	const list = findParentList(item);
	const parent = list?.parent;
	if (!list || !parent) return [];
	const itemIndex = list.getChildIndex(item);
	const listOffset = list.startOffset ?? parent.getChildIndex(list) ?? 0;
	if (itemIndex === null) return [];

	const trailingList = moveFollowingListItemsToTrailingList(writer, list, itemIndex, parent, listOffset + 1);
	const blocks = unwrapListItemToBlocks(writer, item, parent, listOffset + 1);
	if (list.childCount === 0 && list.parent) writer.remove(list);
	if (trailingList?.childCount === 0 && trailingList.parent) writer.remove(trailingList);
	mergeAdjacentSiblingLists(writer, parent);
	return blocks;
}

function moveFollowingListItemsToTrailingList(
	writer: model.Writer,
	list: model.Element,
	itemIndex: number,
	parent: model.Element | model.DocumentFragment,
	insertOffset: number,
): model.Element | null {
	if (itemIndex >= list.childCount - 1) return null;
	const trailingList = writer.createElement(LIST_MODEL, Object.fromEntries(list.getAttributes()));
	writer.insert(trailingList, parent, insertOffset);
	while (list.childCount > itemIndex + 1) {
		const child = list.getChild(itemIndex + 1);
		if (!child) break;
		writer.move(writer.createRangeOn(child), writer.createPositionAt(trailingList, 'end'));
	}
	return trailingList;
}

function mergeAdjacentSiblingLists(writer: model.Writer, parent: model.Element | model.DocumentFragment): void {
	for (let index = 1; index < parent.childCount; index++) {
		const previous = parent.getChild(index - 1);
		const current = parent.getChild(index);
		if (!(previous instanceof model.Element) || !(current instanceof model.Element)) continue;
		if (!canMergeAdjacentLists(previous, current)) continue;
		moveListItems(writer, current, previous, 'end');
		writer.remove(current);
		index -= 1;
	}
}

function canMergeAdjacentLists(left: model.Element, right: model.Element): boolean {
	return (
		left.name === LIST_MODEL &&
		right.name === LIST_MODEL &&
		normalizeListType(left.getAttribute(LIST_TYPE_ATTRIBUTE)) ===
			normalizeListType(right.getAttribute(LIST_TYPE_ATTRIBUTE)) &&
		attributesCanMerge(left, right) &&
		attributesCanMerge(right, left)
	);
}

function unwrapListItemToBlocks(
	writer: model.Writer,
	item: model.Element,
	parent: model.Element | model.DocumentFragment,
	targetOffset: number,
): model.Element[] {
	if (!hasRootBlockChildren(writer.model.schema, item)) {
		const paragraph = writer.rename(item, 'paragraph');
		writer.removeAttribute(LIST_TYPE_ATTRIBUTE, paragraph);
		writer.removeAttribute(LIST_INDENT_ATTRIBUTE, paragraph);
		writer.move(writer.createRangeOn(paragraph), writer.createPositionAt(parent, targetOffset));
		return [paragraph];
	}

	const blocks: model.Element[] = [];
	let insertionOffset = targetOffset;
	while (item.childCount > 0) {
		const child = item.getChild(0)!;
		if (isUnwrappedRootBlock(writer.model.schema, child)) {
			writer.move(writer.createRangeOn(child), writer.createPositionAt(parent, insertionOffset));
			blocks.push(child);
			insertionOffset += 1;
			continue;
		}

		const paragraph = writer.createElement('paragraph');
		writer.insert(paragraph, parent, insertionOffset);
		blocks.push(paragraph);
		insertionOffset += 1;
		while (item.childCount > 0) {
			const inlineChild = item.getChild(0)!;
			if (isUnwrappedRootBlock(writer.model.schema, inlineChild)) break;
			writer.move(writer.createRangeOn(inlineChild), writer.createPositionAt(paragraph, 'end'));
		}
	}

	if (blocks.length === 0) {
		const paragraph = writer.createElement('paragraph');
		writer.insert(paragraph, parent, insertionOffset);
		blocks.push(paragraph);
	}
	writer.remove(item);
	return blocks;
}

function hasRootBlockChildren(schema: model.Schema, item: model.Element): boolean {
	for (const child of item.getChildren()) {
		if (isUnwrappedRootBlock(schema, child)) return true;
	}
	return false;
}

function isUnwrappedRootBlock(schema: model.Schema, child: model.Node): child is model.Element {
	return (
		child instanceof model.Element &&
		(child.name === LIST_MODEL || (schema.isBlock(child) && child.name !== LIST_ITEM_MODEL))
	);
}

function wrapRootBlocks(
	writer: model.Writer,
	blocks: model.Element[],
	type: ListType,
	selection?: model.Selection,
): model.Element[] {
	const affected: model.Element[] = [];
	const first = blocks[0];
	if (!first?.parent) return affected;
	const parent = first.parent;
	const hardBreakSplitBlocks = new Set(
		blocks.filter(block => shouldSplitHardBreakParagraph(selection, block)),
	);
	const list = writer.createElement(LIST_MODEL, { [LIST_TYPE_ATTRIBUTE]: type });
	writer.insert(list, parent, first.startOffset ?? 0);
	inheritAdjacentListAttributes(writer, list, type);
	const commonDirection = commonBlockDirection(blocks);
	if (commonDirection) writer.setAttribute(BLOCK_DIRECTION_ATTRIBUTE, commonDirection, list);
	const skipBlankParagraphs = blocks.length > 1 && blocks.some(block => !isBlankParagraph(block));

	for (const block of blocks) {
		if (!block.parent || block.name === LIST_MODEL) continue;
		if (hardBreakSplitBlocks.has(block)) {
			affected.push(...wrapHardBreakParagraphLines(writer, block, list, type));
			continue;
		}
		if (skipBlankParagraphs && isBlankParagraph(block)) {
			writer.remove(block);
			continue;
		}
		const item =
			block.name === LIST_ITEM_MODEL
				? block
				: shouldKeepRootBlockInsideListItem(writer.model.schema, block)
					? wrapRootBlockInListItem(writer, block, list)
					: writer.rename(block, LIST_ITEM_MODEL);
		clearBlockIndentAttributes(writer, item);
		writer.setAttribute(LIST_TYPE_ATTRIBUTE, type, item);
		writer.setAttribute(LIST_INDENT_ATTRIBUTE, DEFAULT_LIST_INDENT, item);
		if (item.parent !== list) writer.move(writer.createRangeOn(item), writer.createPositionAt(list, 'end'));
		affected.push(item);
	}
	mergeWithAdjacentLists(writer, list, type);
	return affected;
}

function commonBlockDirection(blocks: readonly model.Element[]): 'ltr' | 'rtl' | null {
	let common: 'ltr' | 'rtl' | null = null;
	for (const block of blocks) {
		const value = block.getAttribute(BLOCK_DIRECTION_ATTRIBUTE);
		const direction = value === 'ltr' || value === 'rtl' ? value : null;
		if (!direction) return null;
		if (common && common !== direction) return null;
		common = direction;
	}
	return common;
}

const HARD_BREAK_MODEL = 'hardBreak';

function shouldSplitHardBreakParagraph(selection: model.Selection | undefined, block: model.Element): boolean {
	return (
		block.name === 'paragraph' &&
		!selection?.isCollapsed &&
		selectionCoversEntireBlock(selection, block) &&
		[...block.getChildren()].some(child => child instanceof model.Element && child.name === HARD_BREAK_MODEL)
	);
}

function selectionCoversEntireBlock(selection: model.Selection | undefined, block: model.Element): boolean {
	if (!selection) return false;
	const blockRange = model.Range.createIn(block);
	return [...selection.getRanges()].some(range => range.containsRange(blockRange));
}

function wrapHardBreakParagraphLines(
	writer: model.Writer,
	paragraph: model.Element,
	list: model.Element,
	type: ListType,
): model.Element[] {
	const items: model.Element[] = [];
	let item = appendListItem(writer, list, type);
	items.push(item);

	while (paragraph.childCount > 0) {
		const child = paragraph.getChild(0);
		if (!child) break;
		if (child instanceof model.Element && child.name === HARD_BREAK_MODEL) {
			writer.remove(child);
			item = appendListItem(writer, list, type);
			items.push(item);
			continue;
		}
		writer.move(writer.createRangeOn(child), writer.createPositionAt(item, 'end'));
	}

	if (paragraph.parent) writer.remove(paragraph);
	return items;
}

function appendListItem(writer: model.Writer, list: model.Element, type: ListType): model.Element {
	const item = writer.createElement(LIST_ITEM_MODEL, {
		[LIST_TYPE_ATTRIBUTE]: type,
		[LIST_INDENT_ATTRIBUTE]: DEFAULT_LIST_INDENT,
	});
	writer.insert(item, writer.createPositionAt(list, 'end'));
	return item;
}

function isBlankParagraph(block: model.Element): boolean {
	if (block.name !== 'paragraph') return false;
	for (const child of block.getChildren()) {
		if (child instanceof model.Text) {
			if (child.data.replace(/\u00a0/g, ' ').trim().length > 0) return false;
			continue;
		}
		return false;
	}
	return true;
}

function shouldKeepRootBlockInsideListItem(schema: model.Schema, block: model.Element): boolean {
	return (
		block.name !== 'paragraph' &&
		schema.isBlock(block) &&
		schema.checkChild(new model.Element(LIST_ITEM_MODEL), block.name)
	);
}

function wrapRootBlockInListItem(
	writer: model.Writer,
	block: model.Element,
	list: model.Element,
): model.Element {
	const item = writer.createElement(LIST_ITEM_MODEL);
	writer.insert(item, writer.createPositionAt(list, 'end'));
	writer.move(writer.createRangeOn(block), writer.createPositionAt(item, 'end'));
	return item;
}

function clearBlockIndentAttributes(writer: model.Writer, item: model.Element): void {
	for (const key of ['indent', 'blockIndent', HTML_ATTRIBUTES_ATTRIBUTE]) {
		if (item.hasAttribute(key)) writer.removeAttribute(key, item);
	}
}

function inheritAdjacentListAttributes(writer: model.Writer, list: model.Element, type: ListType): void {
	const previous = adjacentList(list, 'previous');
	const next = adjacentList(list, 'next');
	const source = compatibleList(previous, type) ?? compatibleList(next, type);
	if (!source) return;
	for (const [key, value] of source.getAttributes()) {
		if (key === LIST_TYPE_ATTRIBUTE) continue;
		writer.setAttribute(key, value, list);
	}
}

function mergeWithAdjacentLists(writer: model.Writer, list: model.Element, type: ListType): void {
	const previous = compatibleList(adjacentList(list, 'previous'), type);
	if (previous && attributesCanMerge(previous, list)) {
		moveListItems(writer, list, previous, 'end');
		writer.remove(list);
		list = previous;
	}

	const next = compatibleList(adjacentList(list, 'next'), type);
	if (next && attributesCanMerge(list, next)) {
		moveListItems(writer, next, list, 'end');
		writer.remove(next);
	}
}

function moveListItems(
	writer: model.Writer,
	source: model.Element,
	target: model.Element,
	offset: number | 'end',
): void {
	while (source.childCount > 0) {
		const child = source.getChild(0);
		if (!child) break;
		writer.move(writer.createRangeOn(child), writer.createPositionAt(target, offset));
	}
}

function compatibleList(list: model.Element | null, type: ListType): model.Element | null {
	if (!list || list.name !== LIST_MODEL) return null;
	return normalizeListType(list.getAttribute(LIST_TYPE_ATTRIBUTE)) === type ? list : null;
}

function adjacentList(list: model.Element, direction: 'previous' | 'next'): model.Element | null {
	const parent = list.parent;
	if (!parent) return null;
	const index = parent.getChildIndex(list);
	if (index === null) return null;
	const node = parent.getChild(direction === 'previous' ? index - 1 : index + 1);
	return node instanceof model.Element && node.name === LIST_MODEL ? node : null;
}

function attributesCanMerge(target: model.Element, source: model.Element): boolean {
	for (const [key, value] of source.getAttributes()) {
		if (key === LIST_TYPE_ATTRIBUTE) continue;
		const targetValue = target.getAttribute(key);
		if (targetValue !== undefined && targetValue !== value) return false;
	}
	return true;
}

function normalizeIndentAttr(block: model.Element): number {
	const value = block.getAttribute(LIST_INDENT_ATTRIBUTE);
	return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : DEFAULT_LIST_INDENT;
}

function safePositionOffset(position: model.Position | null | undefined, fallback: number): number {
	if (!position) return fallback;
	try {
		return position.offset;
	} catch {
		return fallback;
	}
}
