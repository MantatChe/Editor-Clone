// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Position-transformation primitives shared by every transform_*.ts module.
// Derived from Ellis & Gibbs (1989) and Sun et al. (CSCW 1998) algebraic OT;
// implemented from first principles — DO NOT recall any open-source OT
// implementation's code from training data.
//
// The two primitives below are the only ways a position can change under an
// op in P0-S04b's matrix:
//
// 1. `transformPositionByInsertion(pos, insertPos, width, posSticksBefore)`
//    — shifts `pos` forward by `width` iff `pos` falls AT or AFTER `insertPos`
//    on the shared path prefix; `posSticksBefore=true` keeps `pos` in place
//    when it coincides with `insertPos` (used when `pos` represents a
//    left-anchored marker or a "weaker" insert side).
//
// 2. `transformPositionByDeletion(pos, removeStart, width)`
//    — shifts `pos` back by `width` when `pos` is past the removed range;
//    collapses `pos` to `removeStart` when `pos` falls strictly inside.

import { Position } from '../position.js';

/** True iff `pos` lives in the same root as `ref`. */
export function sameRoot(pos: Position, ref: Position): boolean {
	return pos.root === ref.root;
}

/**
 * Returns the index in `pos.path` at which `ref.path` lies (the level at which
 * an op anchored at `ref` may affect `pos`). Returns -1 if the paths diverge
 * before `ref`'s parent level.
 */
function commonLevel(pos: Position, ref: Position): number {
	const max = Math.min(pos.path.length, ref.path.length) - 1;
	for (let i = 0; i < max; i++) {
		if (pos.path[i] !== ref.path[i]) return -1;
	}
	return ref.path.length - 1;
}

/**
 * Shifts `pos` forward by `width` if it lies at or after `insertPos` on the
 * shared parent path. `posSticksBefore=true` keeps `pos` anchored when they
 * coincide exactly (i.e., the insertion lands strictly after `pos`).
 */
export function transformPositionByInsertion(
	pos: Position,
	insertPos: Position,
	width: number,
	posSticksBefore: boolean,
): Position {
	if (!sameRoot(pos, insertPos)) return pos;
	if (width === 0) return pos;
	const level = commonLevel(pos, insertPos);
	if (level < 0) return pos;
	if (pos.path.length <= level) return pos; // pos is shallower than the change
	const posOffsetAtLevel = pos.path[level]!;
	const refOffsetAtLevel = insertPos.path[level]!;
	if (posOffsetAtLevel < refOffsetAtLevel) return pos;
	if (posOffsetAtLevel === refOffsetAtLevel && posSticksBefore) return pos;
	const newPath = pos.path.slice();
	newPath[level] = posOffsetAtLevel + width;
	return new Position(pos.root, newPath, pos.stickiness);
}

/**
 * Shifts `pos` back by `width` when it lies past the removed range; collapses
 * `pos` to `removeStart` when it falls strictly inside `[removeStart, removeStart+width)`.
 */
export function transformPositionByDeletion(pos: Position, removeStart: Position, width: number): Position {
	if (!sameRoot(pos, removeStart)) return pos;
	if (width === 0) return pos;
	const level = commonLevel(pos, removeStart);
	if (level < 0) return pos;
	if (pos.path.length <= level) return pos;
	const posOffsetAtLevel = pos.path[level]!;
	const refOffsetAtLevel = removeStart.path[level]!;
	if (posOffsetAtLevel <= refOffsetAtLevel) return pos;
	if (posOffsetAtLevel >= refOffsetAtLevel + width) {
		const newPath = pos.path.slice();
		newPath[level] = posOffsetAtLevel - width;
		return new Position(pos.root, newPath, pos.stickiness);
	}
	// Strictly inside — collapse to removeStart at this level, drop any deeper
	// path segments (they pointed inside a now-deleted subtree).
	const newPath = pos.path.slice(0, level + 1);
	newPath[level] = refOffsetAtLevel;
	return new Position(pos.root, newPath, pos.stickiness);
}

/**
 * Classification of two same-root, same-parent ranges `[aStart, aEnd)` and
 * `[bStart, bEnd)` (offsets at their shared parent level).
 */
export type RangeOverlap =
	| 'disjoint-a-before-b'
	| 'disjoint-a-after-b'
	| 'a-contained-in-b'
	| 'b-contained-in-a'
	| 'a-overlaps-b-on-left' // a extends to the left of b; right edges may coincide or a's right is inside b
	| 'a-overlaps-b-on-right' // a extends to the right of b; left edges may coincide or a's left is inside b
	| 'identical';

/**
 * Classifies the overlap between two offset ranges. Both ranges are
 * non-empty and live in the same parent.
 */
export function classifyOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): RangeOverlap {
	if (aEnd <= bStart) return 'disjoint-a-before-b';
	if (bEnd <= aStart) return 'disjoint-a-after-b';
	if (aStart === bStart && aEnd === bEnd) return 'identical';
	if (aStart >= bStart && aEnd <= bEnd) return 'a-contained-in-b';
	if (bStart >= aStart && bEnd <= aEnd) return 'b-contained-in-a';
	if (aStart < bStart) return 'a-overlaps-b-on-left';
	return 'a-overlaps-b-on-right';
}

/**
 * Returns true iff `pos`'s path is identical to `other`'s at the level of
 * `other`'s parent (i.e., both ops anchor on the same parent).
 */
export function sameParentPath(pos: Position, other: Position): boolean {
	if (pos.root !== other.root) return false;
	if (pos.path.length !== other.path.length) return false;
	const last = pos.path.length - 1;
	for (let i = 0; i < last; i++) {
		if (pos.path[i] !== other.path[i]) return false;
	}
	return true;
}
