// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { findAncestorByName } from './modelutils.js';

/**
 * Preserves code-block newline semantics for Shift+Enter / insertLineBreak.
 *
 * The hard-break feature is intentionally independent from the code-block
 * package, so this helper detects the model element by name and inserts a
 * literal newline without importing code-block internals.
 */
export function insertLineBreakIntoCodeBlock(writer: model.Writer, selection: model.Selection): boolean {
	const first = selection.getFirstPosition();
	const last = selection.getLastPosition() ?? first;
	const firstBlock = findAncestorByName(first, 'codeBlock');
	const lastBlock = findAncestorByName(last, 'codeBlock');
	if (!first || !last || !firstBlock || firstBlock !== lastBlock) return false;

	const start = clamp(Math.min(first.offset, last.offset), 0, firstBlock.maxOffset);
	const end = clamp(Math.max(first.offset, last.offset), 0, firstBlock.maxOffset);
	const text = collectText(firstBlock);
	const next = text.slice(0, start) + '\n' + text.slice(end);

	if (firstBlock.maxOffset > 0) writer.remove(writer.createRangeIn(firstBlock));
	if (next.length > 0) writer.insertText(next, {}, firstBlock, 0);
	writer.setSelection(writer.createPositionAt(firstBlock, start + 1));
	return true;
}

function collectText(element: model.Element): string {
	let output = '';
	for (const child of element.getChildren()) {
		if (child instanceof model.Text) output += child.data;
	}
	return output;
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}
