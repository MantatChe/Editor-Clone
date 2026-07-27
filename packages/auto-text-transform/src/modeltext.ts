// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export interface TextBeforePosition {
	readonly text: string;
	readonly modelOffsets: readonly number[];
	readonly codeTextOffsets: readonly boolean[];
}

/** Collects inline text from the current parent before a collapsed selection. */
export function collectTextBeforePosition(position: model.Position): TextBeforePosition | null {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return null;
	let out = '';
	let modelOffsets: number[] = [];
	let codeTextOffsets: boolean[] = [];
	for (const child of parent.getChildren()) {
		const childStart = child.startOffset ?? 0;
		if (childStart >= position.offset) break;
		if (child instanceof model.Text) {
			const take = Math.min(child.data.length, Math.max(0, position.offset - childStart));
			const isCode = child.getAttribute('code') === true;
			for (let index = 0; index <= take; index++) {
				modelOffsets[out.length + index] = childStart + index;
			}
			for (let index = 0; index < take; index++) {
				codeTextOffsets[out.length + index] = isCode;
			}
			out += child.data.slice(0, take);
			continue;
		}
		out = '';
		modelOffsets = [];
		codeTextOffsets = [];
	}
	return { text: out, modelOffsets, codeTextOffsets };
}

export function modelOffsetAtTextOffset(collected: TextBeforePosition, textOffset: number): number | null {
	const offset = collected.modelOffsets[textOffset];
	return typeof offset === 'number' ? offset : null;
}

export function textRangeContainsCode(collected: TextBeforePosition, start: number, end: number): boolean {
	for (let index = start; index < end; index++) {
		if (collected.codeTextOffsets[index] === true) return true;
	}
	return false;
}

/** Returns whether a collapsed selection is inside code-like content. */
export function selectionIsInCodeContext(selection: model.Selection, schema: model.Schema): boolean {
	const position = selection.getFirstPosition();
	if (!position) return false;
	const block = findTextBlockAtPosition(schema, position);
	if (block?.name === 'codeBlock') return true;
	const text = textAtCollapsedPosition(position);
	return text?.getAttribute('code') === true;
}

/** Collects attributes from the text run immediately before an offset. */
export function collectReplacementAttributes(parent: model.Element, offset: number): Record<string, unknown> {
	let fallback: model.Text | null = null;
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const start = child.startOffset ?? 0;
		const end = start + child.data.length;
		if (offset > start && offset <= end) return Object.fromEntries(child.getAttributes());
		if (end <= offset) fallback = child;
		if (start > offset) break;
	}
	return fallback ? Object.fromEntries(fallback.getAttributes()) : {};
}

function textAtCollapsedPosition(position: model.Position): model.Text | null {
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
