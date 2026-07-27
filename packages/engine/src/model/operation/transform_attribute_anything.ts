// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Attribute × {Insert, Remove}  and  {Insert, Remove} × Attribute.
//
// Rules:
//   - {Insert, Remove} × Attribute: an Attribute op does NOT move positions,
//     so the data op is a pure pass-through.
//   - Attribute × Insert: shift the Attribute's range start/end forward by
//     the insert width if they fall at-or-after the insert. Range start
//     uses posSticksBefore=false (new nodes at exact start are EXCLUDED);
//     range end uses posSticksBefore=true (new nodes at exact end are
//     EXCLUDED). This matches conservative attribute semantics — new
//     content does not inherit the attribute unless typed strictly inside.
//   - Attribute × Remove: shift the Attribute's range endpoints back by
//     the remove width if past the removed range; collapse endpoints that
//     fall strictly inside. If both endpoints collapse to the same point,
//     the Attribute becomes a NoOperation (empty range).

import { AttributeOperation } from './attributeoperation.js';
import type { InsertOperation } from './insertoperation.js';
import { NoOperation } from './nooperation.js';
import type { RemoveOperation } from './removeoperation.js';
import { Position } from '../position.js';
import { Range } from '../range.js';
import type { Operation } from './operation.js';
import type { TransformContext } from './transform.js';
import { sameParentPath, transformPositionByDeletion } from './transformhelpers.js';

function insertWidth(op: InsertOperation): number {
	let total = 0;
	for (const n of op.nodes) total += n.offsetSize;
	return total;
}

export function handleInsertAttribute(a: Operation): Operation[] {
	return [a.clone()];
}
export function handleRemoveAttribute(a: Operation): Operation[] {
	return [a.clone()];
}

function withOffsetRange(a: AttributeOperation, startOffset: number, endOffset: number): AttributeOperation {
	const parentPath = a.range.start.path.slice(0, -1);
	const startPath = [...parentPath, startOffset];
	const endPath = [...parentPath, endOffset];
	const start = new Position(a.range.start.root, startPath, a.range.start.stickiness);
	const end = new Position(a.range.end.root, endPath, a.range.end.stickiness);
	return new AttributeOperation(a.baseVersion, new Range(start, end), a.key, a.oldValue, a.newValue);
}

export function handleAttributeInsert(a: Operation, b: Operation, _ctx: TransformContext): Operation[] {
	const aAttr = a as AttributeOperation;
	const bIns = b as InsertOperation;
	if (bIns.nodes.length === 0) return [aAttr.clone()];
	if (!sameParentPath(aAttr.range.start, bIns.position)) {
		// Cross-parent: pass through. Structural-parent edge cases ship in P13.
		return [aAttr.clone()];
	}
	const w = insertWidth(bIns);
	const lastIdx = aAttr.range.start.path.length - 1;
	const aStart = aAttr.range.start.path[lastIdx]!;
	const aEnd = aAttr.range.end.path[lastIdx]!;
	const insAt = bIns.position.path[lastIdx]!;

	// Case 1: Insert at or after attribute end → range unchanged.
	if (insAt >= aEnd) return [aAttr.clone()];
	// Case 2: Insert at or before attribute start → shift entire range forward.
	if (insAt <= aStart) {
		return [withOffsetRange(aAttr, aStart + w, aEnd + w)];
	}
	// Case 3: Insert strictly inside attribute range (aStart < insAt < aEnd).
	// Split into two ops to AVOID applying the attribute to the just-inserted
	// nodes (which were not part of the original op's intent).
	return [withOffsetRange(aAttr, aStart, insAt), withOffsetRange(aAttr, insAt + w, aEnd + w)];
}

export function handleAttributeRemove(a: Operation, b: Operation, _ctx: TransformContext): Operation[] {
	const aAttr = a as AttributeOperation;
	const bRem = b as RemoveOperation;
	if (bRem.howMany === 0) return [aAttr.clone()];
	const newStart = transformPositionByDeletion(aAttr.range.start, bRem.sourcePosition, bRem.howMany);
	const newEnd = transformPositionByDeletion(aAttr.range.end, bRem.sourcePosition, bRem.howMany);
	if (newStart.isEqual(newEnd)) {
		return [new NoOperation(aAttr.baseVersion)];
	}
	const newRange = new Range(newStart, newEnd);
	return [new AttributeOperation(aAttr.baseVersion, newRange, aAttr.key, aAttr.oldValue, aAttr.newValue)];
}
