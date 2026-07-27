// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Remove × Remove.
//
// All cases assume both ops anchor on the same parent (same path prefix); for
// different parents we fall back to the deletion-shift rule via the helper.
//
// Range A := [aStart, aStart + a.howMany)
// Range B := [bStart, bStart + b.howMany)
//
// Cases at shared parent:
//   disjoint a before b → a unchanged
//   disjoint a after b  → a.sourcePosition shifted back by b.howMany
//   identical            → a becomes NoOperation
//   a ⊂ b                → a becomes NoOperation
//   b ⊂ a (strict)       → a.howMany shrinks by b.howMany; source unchanged
//   a-overlaps-b-on-left  → a.howMany shrinks to (bStart - aStart)
//   a-overlaps-b-on-right → a.sourcePosition = bStart in post-b coords =
//                           bStart shifted back to bStart (since b removed [bStart,bEnd),
//                           the post-b position of original bEnd is bStart);
//                           a.howMany = (aStart + a.howMany) - bEnd
//
// If `ctx.forceWeakRemove && !ctx.aIsStrong`, any overlap collapses a → NoOp.

import { NoOperation } from './nooperation.js';
import { RemoveOperation } from './removeoperation.js';
import type { Operation } from './operation.js';
import { Position } from '../position.js';
import type { TransformContext } from './transform.js';
import { classifyOverlap, sameParentPath, sameRoot, transformPositionByDeletion } from './transformhelpers.js';

export function handleRemoveRemove(a: Operation, b: Operation, ctx: TransformContext): Operation[] {
	const aRem = a as RemoveOperation;
	const bRem = b as RemoveOperation;
	if (aRem.howMany === 0) return [new NoOperation(aRem.baseVersion)];
	if (bRem.howMany === 0) return [aRem.clone()];
	if (!sameRoot(aRem.sourcePosition, bRem.sourcePosition)) return [aRem.clone()];

	if (!sameParentPath(aRem.sourcePosition, bRem.sourcePosition)) {
		// Different parents on the same root — only the simple "shift by b" rule
		// applies. If a's source is past b's range at the common level, shift.
		const newSrc = transformPositionByDeletion(aRem.sourcePosition, bRem.sourcePosition, bRem.howMany);
		if (newSrc === aRem.sourcePosition) return [aRem.clone()];
		return [new RemoveOperation(aRem.baseVersion, newSrc, aRem.howMany, aRem.targetPosition)];
	}

	const lastIdx = aRem.sourcePosition.path.length - 1;
	const aStart = aRem.sourcePosition.path[lastIdx]!;
	const aEnd = aStart + aRem.howMany;
	const bStart = bRem.sourcePosition.path[lastIdx]!;
	const bEnd = bStart + bRem.howMany;
	const overlap = classifyOverlap(aStart, aEnd, bStart, bEnd);

	const weakDropsOnOverlap = ctx.forceWeakRemove === true && ctx.aIsStrong === false;

	switch (overlap) {
		case 'disjoint-a-before-b':
			return [aRem.clone()];
		case 'disjoint-a-after-b': {
			const newPath = aRem.sourcePosition.path.slice();
			newPath[lastIdx] = aStart - bRem.howMany;
			return [
				new RemoveOperation(
					aRem.baseVersion,
					new Position(aRem.sourcePosition.root, newPath, aRem.sourcePosition.stickiness),
					aRem.howMany,
					aRem.targetPosition,
				),
			];
		}
		case 'identical':
		case 'a-contained-in-b':
			return [new NoOperation(aRem.baseVersion)];
		case 'b-contained-in-a': {
			if (weakDropsOnOverlap) return [new NoOperation(aRem.baseVersion)];
			return [
				new RemoveOperation(
					aRem.baseVersion,
					aRem.sourcePosition,
					aRem.howMany - bRem.howMany,
					aRem.targetPosition,
				),
			];
		}
		case 'a-overlaps-b-on-left': {
			if (weakDropsOnOverlap) return [new NoOperation(aRem.baseVersion)];
			return [new RemoveOperation(aRem.baseVersion, aRem.sourcePosition, bStart - aStart, aRem.targetPosition)];
		}
		case 'a-overlaps-b-on-right': {
			if (weakDropsOnOverlap) return [new NoOperation(aRem.baseVersion)];
			// Post-b, what was at bEnd is now at bStart; what was at aEnd is at (aEnd - b.howMany).
			const newPath = aRem.sourcePosition.path.slice();
			newPath[lastIdx] = bStart;
			return [
				new RemoveOperation(
					aRem.baseVersion,
					new Position(aRem.sourcePosition.root, newPath, aRem.sourcePosition.stickiness),
					aEnd - bEnd,
					aRem.targetPosition,
				),
			];
		}
		default: {
			// Exhaustive guard
			const _never: never = overlap;
			throw new Error(`transform_remove_remove: unreachable overlap=${_never}`);
		}
	}
}
