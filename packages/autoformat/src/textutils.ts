// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { CODE_BLOCK_MODEL } from '@editor-clone/code-block';

export function collectTextBeforePosition(position: model.Position): string | null {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return null;
	let out = '';
	for (const child of parent.getChildren()) {
		const childStart = child.startOffset ?? 0;
		if (childStart >= position.offset) break;
		if (child instanceof model.Text) {
			const take = Math.min(child.data.length, Math.max(0, position.offset - childStart));
			out += child.data.slice(0, take);
		}
	}
	return out;
}

export function collectTextAfterPosition(position: model.Position): string | null {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return null;
	let out = '';
	for (const child of parent.getChildren()) {
		const childStart = child.startOffset ?? 0;
		if (!(child instanceof model.Text)) continue;
		const childEnd = childStart + child.data.length;
		if (childEnd <= position.offset) continue;
		const start = Math.max(0, position.offset - childStart);
		out += child.data.slice(start);
	}
	return out;
}

export function selectionIsInCodeContext(selection: model.Selection, schema: model.Schema): boolean {
	const position = selection.getFirstPosition();
	if (!position) return false;
	const block = findTextBlockAtPosition(schema, position);
	if (block?.name === CODE_BLOCK_MODEL) return true;
	const text = textAtCollapsedPosition(position);
	return !!text && text.getAttribute('code') === true;
}

export function textAtCollapsedPosition(position: model.Position | null): model.Text | null {
	if (!position) return null;
	if (position.textNode instanceof model.Text) return position.textNode;
	if (position.nodeBefore instanceof model.Text) return position.nodeBefore;
	if (position.nodeAfter instanceof model.Text) return position.nodeAfter;
	return null;
}

function findTextBlockAtPosition(schema: model.Schema, position: model.Position): model.Element | null {
	let current: model.Element | model.DocumentFragment | null | undefined = position.parent;
	while (current) {
		if (current instanceof model.Element && current.name !== '$root' && schema.isBlock(current)) {
			return current;
		}
		current = current.parent as model.Element | model.DocumentFragment | null | undefined;
	}
	return null;
}
