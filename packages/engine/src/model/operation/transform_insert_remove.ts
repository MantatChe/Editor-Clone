// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Insert × Remove (and Remove × Insert by symmetric handler).
//
// Algebra:
//
// Insert × Remove (rewrite Insert against Remove):
//   - a.position ≤ b.sourceStart            → a unchanged
//   - a.position ≥ b.sourceStart + b.howMany → a.position shifted back by b.howMany
//   - a.position strictly inside b range    → a.position collapsed to b.sourceStart
//
// Remove × Insert (rewrite Remove against Insert):
//   - b.position ≤ a.sourceStart            → a.sourcePosition shifted forward by b width
//   - b.position ≥ a.sourceStart + a.howMany → a unchanged
//   - b.position strictly inside a's range  → P0-S04b SIMPLIFICATION: a's width
//     grows by b's insert width, sweeping the just-inserted nodes into the
//     remove. (The "split into two removes" form is correct algebra but
//     deferred to P13 because the engine has no atomic op composer here.)
//     Documented in specs/phase-0/ot-minimum-viable.md §3.3.

import type { Node } from '../node.js';
import { InsertOperation } from './insertoperation.js';
import { NoOperation } from './nooperation.js';
import { RemoveOperation } from './removeoperation.js';
import type { Operation } from './operation.js';
import type { TransformContext } from './transform.js';
import { transformPositionByDeletion, transformPositionByInsertion, sameRoot } from './transformhelpers.js';

function insertWidth(nodes: readonly Node[]): number {
	let total = 0;
	for (const n of nodes) total += n.offsetSize;
	return total;
}

export function handleInsertRemove(a: Operation, b: Operation, _ctx: TransformContext): Operation[] {
	const aIns = a as InsertOperation;
	const bRem = b as RemoveOperation;
	if (aIns.nodes.length === 0) return [aIns.clone()];
	if (bRem.howMany === 0) return [aIns.clone()];
	if (!sameRoot(aIns.position, bRem.sourcePosition)) return [aIns.clone()];

	// Check if the insertion lands strictly INSIDE b's removed range.
	if (aIns.position.path.length === bRem.sourcePosition.path.length) {
		const samePrefix = aIns.position.path.every((seg, i) =>
			i === aIns.position.path.length - 1 ? true : seg === bRem.sourcePosition.path[i],
		);
		if (samePrefix) {
			const aOffset = aIns.position.path[aIns.position.path.length - 1]!;
			const bStart = bRem.sourcePosition.path[bRem.sourcePosition.path.length - 1]!;
			const bEnd = bStart + bRem.howMany;
			if (aOffset > bStart && aOffset < bEnd) {
				// Insert falls strictly inside the remove range. The destination
				// context vanished; the insert is lost. This is the symmetric
				// counterpart to the Remove × Insert "sweep" simplification —
				// both rules together preserve convergence. Full "preserve and
				// place at remove start" semantics ships in P13.
				return [new NoOperation(aIns.baseVersion)];
			}
		}
	}

	const newPos = transformPositionByDeletion(aIns.position, bRem.sourcePosition, bRem.howMany);
	if (newPos === aIns.position) return [aIns.clone()];
	return [new InsertOperation(aIns.baseVersion, newPos, [...aIns.nodes], aIns.shouldReceiveAttributes)];
}

export function handleRemoveInsert(a: Operation, b: Operation, _ctx: TransformContext): Operation[] {
	const aRem = a as RemoveOperation;
	const bIns = b as InsertOperation;
	if (aRem.howMany === 0) return [aRem.clone()];
	if (bIns.nodes.length === 0) return [aRem.clone()];
	if (!sameRoot(aRem.sourcePosition, bIns.position)) return [aRem.clone()];

	const bWidth = insertWidth(bIns.nodes);

	// Check if b's insertion lands strictly inside a's source range.
	if (
		aRem.sourcePosition.root === bIns.position.root &&
		bIns.position.path.length === aRem.sourcePosition.path.length
	) {
		const same = aRem.sourcePosition.path.every((seg, i) =>
			i === aRem.sourcePosition.path.length - 1 ? true : seg === bIns.position.path[i],
		);
		if (same) {
			const aStart = aRem.sourcePosition.path[aRem.sourcePosition.path.length - 1]!;
			const aEnd = aStart + aRem.howMany;
			const bAt = bIns.position.path[bIns.position.path.length - 1]!;
			if (bAt > aStart && bAt < aEnd) {
				// P0-S04b simplification: sweep the new nodes into the remove.
				return [
					new RemoveOperation(
						aRem.baseVersion,
						aRem.sourcePosition,
						aRem.howMany + bWidth,
						aRem.targetPosition,
					),
				];
			}
		}
	}

	// Otherwise shift source if b is at or before a's start.
	const newSrc = transformPositionByInsertion(aRem.sourcePosition, bIns.position, bWidth, /* sticksBefore */ false);
	if (newSrc === aRem.sourcePosition) return [aRem.clone()];
	return [new RemoveOperation(aRem.baseVersion, newSrc, aRem.howMany, aRem.targetPosition)];
}
