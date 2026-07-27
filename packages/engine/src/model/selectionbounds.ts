// SPDX-License-Identifier: MIT

import type { DocumentSelection } from './documentselection.js';
import { Position } from './position.js';
import { Range } from './range.js';
import type { Writer } from './writer.js';

/**
 * Clamps live document-selection endpoints that overshoot their resolved parent
 * (`offset > parent.maxOffset`). This can happen briefly after paste/move/delete
 * batches shrink the tree before the next explicit selection write lands.
 */
export function clampDocumentSelectionToBounds(
	writer: Writer,
	selection: DocumentSelection,
): boolean {
	const ranges = [...selection.getRanges()];
	if (ranges.length === 0) return false;

	const clamped: Range[] = [];
	let changed = false;

	for (const range of ranges) {
		const start = clampPositionToParentBounds(range.start);
		const end = clampPositionToParentBounds(range.end);
		if (!start || !end) {
			changed = true;
			continue;
		}
		if (!start.isEqual(range.start) || !end.isEqual(range.end)) {
			changed = true;
		}
		clamped.push(createNormalizedRange(start, end));
	}

	if (!changed) return false;

	if (clamped.length === 0) {
		const root = writer.model.getRoot('main');
		if (!root) return false;
		writer.setSelection(writer.createPositionAt(root, 0));
		return true;
	}

	writer.setSelection(clamped, { backward: selection.isBackward });
	return true;
}

function clampPositionToParentBounds(position: Position): Position | null {
	try {
		const parent = position.parent;
		const offset = position.offset;
		if (offset <= parent.maxOffset) return position;
		return Position.fromParentAndOffset(parent, parent.maxOffset, position.stickiness);
	} catch {
		return null;
	}
}

function createNormalizedRange(start: Position, end: Position): Range {
	if (start.isAfter(end)) return new Range(end, end);
	return new Range(start, end);
}
