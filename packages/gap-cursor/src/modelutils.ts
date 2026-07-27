// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export type GapCursorSide = 'before' | 'after';

export interface GapCursorContext {
	readonly root: model.RootElement;
	readonly offset: number;
	readonly side: GapCursorSide;
	readonly object: model.Element;
}

export function isBlockObject(schema: model.Schema, node: model.Node | null | undefined): node is model.Element {
	return (
		node instanceof model.Element &&
		schema.isObject(node) &&
		(schema.isBlock(node) || node.parent instanceof model.RootElement)
	);
}

export function isGapCursorPosition(selection: model.Selection, schema: model.Schema): boolean {
	return findGapCursorContext(selection, schema) !== null;
}

export function findGapCursorContext(
	selection: model.Selection,
	schema: model.Schema,
	preferredSide?: GapCursorSide | null,
): GapCursorContext | null {
	if (!selection.isCollapsed) return null;
	const position = selection.getFirstPosition();
	if (!position || !(position.parent instanceof model.RootElement)) return null;
	return findGapCursorContextAtPosition(position, schema, preferredSide);
}

export function findGapCursorContextAtPosition(
	position: model.Position,
	schema: model.Schema,
	preferredSide?: GapCursorSide | null,
): GapCursorContext | null {
	if (!(position.parent instanceof model.RootElement)) return null;
	const before = position.nodeBefore;
	const after = position.nodeAfter;
	const beforeObject = isBlockObject(schema, before) ? before : null;
	const afterObject = isBlockObject(schema, after) ? after : null;

	if (preferredSide === 'after' && beforeObject) {
		return { root: position.parent, offset: position.offset, object: beforeObject, side: 'after' };
	}
	if (preferredSide === 'before' && afterObject) {
		return { root: position.parent, offset: position.offset, object: afterObject, side: 'before' };
	}
	if (afterObject) {
		return { root: position.parent, offset: position.offset, object: afterObject, side: 'before' };
	}
	if (beforeObject) {
		return { root: position.parent, offset: position.offset, object: beforeObject, side: 'after' };
	}
	return null;
}

export function getTopLevelBlock(position: model.Position, schema: model.Schema): model.Element | null {
	let node: model.Node | model.DocumentFragment | null = position.parent;
	while (node && !(node instanceof model.RootElement)) {
		if (node instanceof model.Element && node.parent instanceof model.RootElement && schema.isBlock(node)) {
			return node;
		}
		node = node.parent ?? null;
	}
	return null;
}

export function acceptsText(schema: model.Schema, node: model.Node | null | undefined): node is model.Element {
	return node instanceof model.Element && schema.checkChild(node, '$text');
}
