// SPDX-License-Identifier: MIT

import type Conversion from '../conversion/conversion.js';
import { DocumentFragment } from '../model/documentfragment.js';
import { Element } from '../model/element.js';
import type { Node } from '../model/node.js';
import type { Position } from '../model/position.js';
import { RootElement } from '../model/rootelement.js';
import type { Schema } from '../model/schema.js';
import type { Selection } from '../model/selection.js';
import { Text } from '../model/text.js';
import type { Writer } from '../model/writer.js';
import type { ViewDocumentFragment } from '../view/documentfragment.js';
import ViewElement from '../view/element.js';

const TOP_LEVEL_OBJECT_WRAPPER_VIEW_NAMES = new Set(['figure', 'picture']);

/** Upcasts a sanitized HTML view fragment and inserts it at the model selection. */
export function insertHtmlViewFragmentAtSelection(
	writer: Writer,
	conversion: Conversion,
	schema: Schema,
	viewFragment: ViewDocumentFragment,
	selection: Selection,
): void {
	let position = normalizeInsertionPosition(writer, selection.getFirstPosition());
	if (!selection.isCollapsed) {
		const removeAnchor = position;
		for (const range of [...selection.getRanges()].filter(range => !isInGraveyard(range.root))) {
			writer.remove(range);
		}
		position = recoverPositionAfterRemoval(writer, removeAnchor);
		if (position) writer.setSelection(position);
	}

	const modelHolder = new DocumentFragment();
	const preserveSoleEmptyBlockBeforeObject = hasTopLevelObjectWrapper(viewFragment);
	conversion.upcast.convert(viewFragment, writer, modelHolder);

	let nodes = modelHolder._removeChildren(0, modelHolder.childCount);
	if (nodes.length === 0) return;

	if (nodes.length > 1 && nodes.some(node => isBlockLikeForInsertion(schema, node))) {
		nodes = nodes.filter(node => !(node instanceof Text && node.data.trim() === ''));
		if (nodes.length === 0) return;
	}

	position = recoverPositionAfterRemoval(writer, position ?? selection.getFirstPosition());
	if (!position) return;

	const listItemsPosition = insertPastedBlocksAsSiblingListItems(writer, schema, nodes, position);
	if (listItemsPosition) {
		writer.setSelection(listItemsPosition);
		return;
	}

	if (nodes.length > 1 && nodes.every(node => isBlockLikeForInsertion(schema, node))) {
		const enclosing = findEnclosingBlock(position, schema);
		if (
			enclosing &&
			isElementEmpty(enclosing) &&
			enclosing.parent &&
			nodes.every(node => node instanceof Element && !schema.isObject(node)) &&
			canInsertNodesInto(schema, nodes, enclosing.parent)
		) {
			const insertParent = enclosing.parent;
			let insertPosition = writer.createPositionAt(insertParent, enclosing.startOffset ?? insertParent.maxOffset);
			writer.remove(enclosing);
			insertPosition = recoverPositionAfterRemoval(writer, insertPosition) ?? writer.createPositionAt(insertParent, 'end');
			insertPosition = insertNodesDirectly(writer, nodes, insertPosition);
			writer.setSelection(insertPosition);
			return;
		}
	}

	if (nodes.length === 1 && isBlockLikeForInsertion(schema, nodes[0]!)) {
		const pastedBlock = nodes[0]!;
		const enclosing = findEnclosingBlock(position, schema);
		if (
			enclosing &&
			isElementEmpty(enclosing) &&
			enclosing.parent &&
			shouldReplaceEmptyBlockWithPastedBlock(schema, pastedBlock, enclosing, preserveSoleEmptyBlockBeforeObject) &&
			canInsertNodesInto(schema, [pastedBlock], enclosing.parent)
		) {
			const insertParent = enclosing.parent;
			const insertOffset = enclosing.startOffset ?? insertParent.maxOffset;
			writer.remove(enclosing);
			writer.insert(pastedBlock, insertParent, Math.min(insertOffset, insertParent.maxOffset));
			writer.setSelection(writer.createPositionAt(pastedBlock, pastedBlock.maxOffset));
			return;
		}
		if (enclosing && isElementEmpty(enclosing) && pastedBlock.name === enclosing.name) {
			moveElementChildren(writer, pastedBlock, enclosing);
			writer.setSelection(writer.createPositionAt(enclosing, enclosing.maxOffset));
			return;
		}
		if (enclosing && pastedBlock.name === enclosing.name && canInsertChildrenInto(schema, pastedBlock, enclosing)) {
			const endPosition = insertElementChildrenAtPosition(writer, pastedBlock, position);
			writer.setSelection(endPosition);
			return;
		}
	}

	position = insertNodesAtPosition(writer, schema, nodes, position);
	writer.setSelection(position);
}

function recoverPositionAfterRemoval(writer: Writer, position: Position | null | undefined): Position | null {
	if (!position) return null;
	if (isInGraveyard(position.root)) return fallbackEditablePosition(writer);
	try {
		void position.parent;
		void position.offset;
		return position;
	} catch {
		const root = position.root;
		if (isInGraveyard(root)) return fallbackEditablePosition(writer);
		const topLevelOffset = Math.min(position.path[0] ?? 0, root.maxOffset);
		return writer.createPositionAt(root, topLevelOffset);
	}
}

function normalizeInsertionPosition(writer: Writer, position: Position | null | undefined): Position | null {
	if (!position) return fallbackEditablePosition(writer);
	return isInGraveyard(position.root) ? fallbackEditablePosition(writer) : position;
}

function fallbackEditablePosition(writer: Writer): Position | null {
	const rootName = writer.model.getRootNames()[0] ?? 'main';
	const root = writer.model.getRoot(rootName);
	return root ? writer.createPositionAt(root, 'end') : null;
}

function isInGraveyard(root: unknown): boolean {
	return (root as { rootName?: string } | null | undefined)?.rootName === '$graveyard';
}

function insertNodesAtPosition(writer: Writer, schema: Schema, nodes: Node[], position: Position): Position {
	const insertingBlocks = nodes.some(node => isBlockLikeForInsertion(schema, node));
	if (insertingBlocks) {
		if (canInsertNodesInto(schema, nodes, position.parent)) {
			return insertNodesDirectly(writer, nodes, position);
		}

		let insertPosition = resolveBlockInsertPosition(writer, schema, position);
		if (canInsertNodesInto(schema, nodes, insertPosition.parent)) {
			return insertNodesDirectly(writer, nodes, insertPosition);
		}

		const parent = insertPosition.parent;
		if (parent instanceof Element && schema.isBlock(parent)) {
			if (insertPosition.offset > 0 && insertPosition.offset < parent.maxOffset) {
				insertPosition = writer.split(insertPosition).position;
			} else if (insertPosition.offset === parent.maxOffset) {
				insertPosition = writer.createPositionAfter(parent);
			}
		}

		for (const node of nodes) {
			writer.insert(node, insertPosition.parent, insertPosition.offset);
			insertPosition = writer.createPositionAfter(node);
		}
		return insertPosition;
	}

	let inlinePosition = position;
	for (const node of nodes) {
		writer.insert(node, inlinePosition.parent, inlinePosition.offset);
		inlinePosition = writer.createPositionAfter(node);
	}
	return inlinePosition;
}

function isBlockLikeForInsertion(schema: Schema, node: Node): node is Element {
	return node instanceof Element && (schema.isBlock(node) || (schema.isObject(node) && !schema.isInline(node)));
}

function insertNodesDirectly(writer: Writer, nodes: Node[], position: Position): Position {
	let insertPosition = position;
	for (const node of nodes) {
		writer.insert(node, insertPosition.parent, insertPosition.offset);
		insertPosition = writer.createPositionAfter(node);
	}
	return insertPosition;
}

function insertPastedBlocksAsSiblingListItems(
	writer: Writer,
	schema: Schema,
	nodes: readonly Node[],
	position: Position,
): Position | null {
	if (nodes.length === 0) return null;
	if (!nodes.every(node => node instanceof Element && schema.isBlock(node) && !schema.isObject(node))) return null;

	const currentItem = findEnclosingListItem(position);
	const list = currentItem?.parent;
	if (!(currentItem instanceof Element) || !(list instanceof Element) || list.name !== 'list') return null;
	if (!schema.checkChild(list, 'listItem')) return null;
	if (!positionIsAtEndOfListItem(position, currentItem)) return null;

	const itemIndex = list.getChildIndex(currentItem);
	if (itemIndex === null) return null;

	let insertPosition = writer.createPositionAt(list, itemIndex + 1);
	let lastInserted: Element | null = null;

	for (const node of nodes) {
		if (!(node instanceof Element)) continue;

		if (node.name === 'list') {
			for (const pastedItem of node.getChildren()) {
				if (!(pastedItem instanceof Element) || pastedItem.name !== 'listItem') continue;
				const item = writer.createElement(
					'listItem',
					clonePastedListItemAttributes(currentItem, list, node, pastedItem),
				);
				appendPastedListItemToListItem(writer, schema, pastedItem, item);
				if (item.childCount === 0 && schema.checkChild(item, '$text')) {
					writer.insertText('', {}, item, 0);
				}
				writer.insert(item, insertPosition.parent, insertPosition.offset);
				lastInserted = item;
				insertPosition = writer.createPositionAfter(item);
			}
			continue;
		}

		const item = writer.createElement('listItem', cloneListItemAttributes(currentItem, list));
		appendPastedBlockToListItem(writer, schema, node, item);
		if (item.childCount === 0 && schema.checkChild(item, '$text')) {
			writer.insertText('', {}, item, 0);
		}
		writer.insert(item, insertPosition.parent, insertPosition.offset);
		lastInserted = item;
		insertPosition = writer.createPositionAfter(item);
	}

	return lastInserted ? writer.createPositionAt(lastInserted, lastInserted.maxOffset) : null;
}

function findEnclosingListItem(position: Position): Element | null {
	let current: Node | RootElement | DocumentFragment | null = position.parent;
	while (current) {
		if (current instanceof Element && current.name === 'listItem') return current;
		if (current instanceof RootElement) return null;
		current = current.parent;
	}
	return null;
}

function positionIsAtEndOfListItem(position: Position, item: Element): boolean {
	let current: Node | RootElement | DocumentFragment | null = position.parent;
	let offset = position.offset;
	while (current && current !== item) {
		if (!(current instanceof Element)) return false;
		if (offset !== current.maxOffset) return false;
		offset = current.endOffset ?? -1;
		current = current.parent;
	}
	return current === item && offset === item.maxOffset;
}

function cloneListItemAttributes(item: Element, list: Element): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	for (const [key, value] of item.getAttributes()) {
		attrs[key] = value;
	}
	if (!('listType' in attrs) && list.hasAttribute('listType')) {
		attrs.listType = list.getAttribute('listType');
	}
	if (!('listIndent' in attrs)) {
		attrs.listIndent = 0;
	}
	return attrs;
}

function clonePastedListItemAttributes(
	currentItem: Element,
	currentList: Element,
	pastedList: Element,
	pastedItem: Element,
): Record<string, unknown> {
	const attrs = cloneListItemAttributes(currentItem, currentList);
	for (const [key, value] of pastedItem.getAttributes()) {
		attrs[key] = value;
	}
	if (pastedList.hasAttribute('listType')) {
		attrs.listType = pastedList.getAttribute('listType');
	}
	if (!pastedItem.hasAttribute('listIndent')) {
		attrs.listIndent = currentItem.getAttribute('listIndent') ?? attrs.listIndent ?? 0;
	}
	return attrs;
}

function appendPastedListItemToListItem(writer: Writer, schema: Schema, source: Element, target: Element): void {
	for (const child of source.getChildren()) {
		if (child instanceof Text) {
			if (schema.checkChild(target, '$text')) {
				writer.insertText(child.data, Object.fromEntries(child.getAttributes()), target, 'end');
			}
			continue;
		}

		if (child instanceof Element) {
			if (child.name === 'paragraph') {
				appendPastedBlockToListItem(writer, schema, child, target);
			} else if (schema.checkChild(target, child)) {
				writer.insert(writer.cloneElement(child, true), target, 'end');
			} else {
				appendTextDescendants(writer, schema, child, target);
			}
		}
	}
}

function appendPastedBlockToListItem(writer: Writer, schema: Schema, block: Element, item: Element): void {
	if (block.name !== 'paragraph' && schema.checkChild(item, block)) {
		writer.insert(writer.cloneElement(block, true), item, 'end');
		return;
	}

	for (const child of block.getChildren()) {
		if (child instanceof Text) {
			if (schema.checkChild(item, '$text')) {
				writer.insertText(child.data, Object.fromEntries(child.getAttributes()), item, 'end');
			}
			continue;
		}
		if (child instanceof Element) {
			if (schema.checkChild(item, child)) {
				writer.insert(writer.cloneElement(child, true), item, 'end');
			} else {
				appendTextDescendants(writer, schema, child, item);
			}
		}
	}
}

function appendTextDescendants(writer: Writer, schema: Schema, source: Element, target: Element): void {
	for (const child of source.getChildren()) {
		if (child instanceof Text) {
			if (schema.checkChild(target, '$text')) {
				writer.insertText(child.data, Object.fromEntries(child.getAttributes()), target, 'end');
			}
		} else if (child instanceof Element) {
			appendTextDescendants(writer, schema, child, target);
		}
	}
}

function resolveBlockInsertPosition(writer: Writer, schema: Schema, position: Position): Position {
	const enclosing = findEnclosingBlock(position, schema);
	if (enclosing?.parent) {
		const index = enclosing.parent.getChildIndex(enclosing);
		if (index !== null) {
			return writer.createPositionAt(enclosing.parent, index + 1);
		}
	}
	return position;
}

function findEnclosingBlock(position: Position, schema: Schema): Element | null {
	let parent: Node | RootElement | DocumentFragment | null = position.parent;
	while (parent) {
		if (parent instanceof Element && schema.isBlock(parent)) return parent;
		if (parent instanceof RootElement) return null;
		parent = parent.parent;
	}
	return null;
}

function isElementEmpty(element: Element): boolean {
	if (element.isEmpty) return true;
	if (element.childCount === 1) {
		const child = element.getChild(0);
		if (child instanceof Text && child.data === '') return true;
	}
	return false;
}

function shouldReplaceEmptyBlockWithPastedBlock(
	schema: Schema,
	pastedBlock: Element,
	enclosing: Element,
	preserveSoleEmptyBlockBeforeObject: boolean,
): boolean {
	if (!schema.isObject(pastedBlock)) return true;
	const parent = enclosing.parent;
	if (!parent) return false;
	const index = parent.getChildIndex(enclosing);
	if (index !== null && index > 0) return true;
	return !preserveSoleEmptyBlockBeforeObject;
}

function hasTopLevelObjectWrapper(viewFragment: ViewDocumentFragment): boolean {
	for (const child of viewFragment.getChildren()) {
		if (child instanceof ViewElement && TOP_LEVEL_OBJECT_WRAPPER_VIEW_NAMES.has(child.name.toLowerCase())) return true;
	}
	return false;
}

function moveElementChildren(writer: Writer, from: Element, to: Element): void {
	for (const child of [...from.getChildren()]) {
		if (child instanceof Element) {
			writer.insert(writer.cloneElement(child, true), to, 'end');
		} else if (child instanceof Text) {
			writer.insertText(child.data, Object.fromEntries(child.getAttributes()), to, 'end');
		}
	}
}

function canInsertChildrenInto(schema: Schema, from: Element, to: Element): boolean {
	for (const child of from.getChildren()) {
		if (!schema.checkChild(to, child)) return false;
	}
	return true;
}

function canInsertNodesInto(schema: Schema, nodes: readonly Node[], parent: Element | DocumentFragment): boolean {
	for (const node of nodes) {
		if (!schema.checkChild(parent, node)) return false;
	}
	return true;
}

function insertElementChildrenAtPosition(writer: Writer, from: Element, position: Position): Position {
	let insertPosition = splitTextAtPosition(writer, position);
	for (const child of [...from.getChildren()]) {
		if (child instanceof Element) {
			const clone = writer.cloneElement(child, true);
			writer.insert(clone, insertPosition.parent, insertPosition.offset);
			insertPosition = writer.createPositionAfter(clone);
		} else if (child instanceof Text) {
			const inserted = writer.insertText(
				child.data,
				Object.fromEntries(child.getAttributes()),
				insertPosition.parent,
				insertPosition.offset,
			);
			insertPosition = writer.createPositionAfter(inserted);
		}
	}
	return insertPosition;
}

function splitTextAtPosition(writer: Writer, position: Position): Position {
	const textNode = position.textNode;
	if (!(textNode instanceof Text)) return position;

	const parent = textNode.parent;
	if (!parent) return position;

	const textStart = textNode.startOffset ?? 0;
	const offsetInText = position.offset - textStart;
	if (offsetInText <= 0 || offsetInText >= textNode.data.length) {
		return position;
	}

	const attrs = Object.fromEntries(textNode.getAttributes());
	const before = textNode.data.slice(0, offsetInText);
	const after = textNode.data.slice(offsetInText);
	writer.remove(textNode);
	if (before.length > 0) {
		writer.insertText(before, attrs, parent, textStart);
	}
	const boundaryOffset = textStart + before.length;
	if (after.length > 0) {
		writer.insertText(after, attrs, parent, boundaryOffset);
	}
	return writer.createPositionAt(parent, boundaryOffset);
}
