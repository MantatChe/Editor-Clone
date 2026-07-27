// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Attribute × Attribute.
//
// Cases:
//   1. Different roots or disjoint ranges → a unchanged
//   2. Same range, different `key`        → a unchanged (independent attrs)
//   3. Same range, same `key`, equal newValue → a unchanged (no-op vs no-op)
//   4. Same range, same `key`, different newValue:
//      - aIsStrong  → a unchanged (last-writer-wins, a's write survives)
//      - !aIsStrong → a becomes NoOperation
//   5. Overlapping but not identical, same `key`:
//      - For P0-S04b, we treat the entire `a` as a single op against the
//        intersection rule (case 4). This is a conservative simplification;
//        the "split into per-region ops" variant lives in P13 because it
//        requires sub-range Range arithmetic that we don't yet expose.
//        Result: `a` survives only if `aIsStrong`; otherwise becomes NoOp.

import { AttributeOperation } from './attributeoperation.js';
import { NoOperation } from './nooperation.js';
import type { Operation } from './operation.js';
import { Position } from '../position.js';
import { Range } from '../range.js';
import type { TransformContext } from './transform.js';
import { sameParentPath } from './transformhelpers.js';

function rangesIntersect(a: AttributeOperation, b: AttributeOperation): boolean {
	if (a.range.start.root !== b.range.start.root) return false;
	const aEndBeforeBStart = a.range.end.isBefore(b.range.start) || a.range.end.isEqual(b.range.start);
	if (aEndBeforeBStart) return false;
	const bEndBeforeAStart = b.range.end.isBefore(a.range.start) || b.range.end.isEqual(a.range.start);
	if (bEndBeforeAStart) return false;
	return true;
}

function sameRange(a: AttributeOperation, b: AttributeOperation): boolean {
	return a.range.start.isEqual(b.range.start) && a.range.end.isEqual(b.range.end);
}

/** Builds an Attribute op cloned from `a` but with a new range start/end at
 *  the given offsets in `a`'s shared parent path. */
function withOffsetRange(a: AttributeOperation, startOffset: number, endOffset: number): AttributeOperation {
	const parentPath = a.range.start.path.slice(0, -1);
	const startPath = [...parentPath, startOffset];
	const endPath = [...parentPath, endOffset];
	const start = new Position(a.range.start.root, startPath, a.range.start.stickiness);
	const end = new Position(a.range.end.root, endPath, a.range.end.stickiness);
	return new AttributeOperation(a.baseVersion, new Range(start, end), a.key, a.oldValue, a.newValue);
}

export function handleAttributeAttribute(a: Operation, b: Operation, ctx: TransformContext): Operation[] {
	const aAttr = a as AttributeOperation;
	const bAttr = b as AttributeOperation;

	if (!rangesIntersect(aAttr, bAttr)) return [aAttr.clone()];
	if (aAttr.key !== bAttr.key) return [aAttr.clone()];
	if (Object.is(aAttr.newValue, bAttr.newValue)) return [aAttr.clone()];

	// Identical ranges → straight tie-break.
	if (sameRange(aAttr, bAttr)) {
		return ctx.aIsStrong ? [aAttr.clone()] : [new NoOperation(aAttr.baseVersion)];
	}

	// Per-region split — only well-defined when both ops anchor on the same
	// parent. Cross-parent overlap is a structural edge case that ships in
	// P13; pass through here.
	if (!sameParentPath(aAttr.range.start, bAttr.range.start)) {
		return [aAttr.clone()];
	}

	const lastIdx = aAttr.range.start.path.length - 1;
	const aStart = aAttr.range.start.path[lastIdx]!;
	const aEnd = aAttr.range.end.path[lastIdx]!;
	const bStart = bAttr.range.start.path[lastIdx]!;
	const bEnd = bAttr.range.end.path[lastIdx]!;

	const interStart = Math.max(aStart, bStart);
	const interEnd = Math.min(aEnd, bEnd);

	const out: Operation[] = [];
	// a-only on the left
	if (aStart < interStart) {
		out.push(withOffsetRange(aAttr, aStart, interStart));
	}
	// intersection: tie-break
	if (interStart < interEnd) {
		if (ctx.aIsStrong) {
			out.push(withOffsetRange(aAttr, interStart, interEnd));
		}
		// else: a dies on the overlap, emit nothing for this region
	}
	// a-only on the right
	if (interEnd < aEnd) {
		out.push(withOffsetRange(aAttr, interEnd, aEnd));
	}

	if (out.length === 0) return [new NoOperation(aAttr.baseVersion)];
	return out;
}
