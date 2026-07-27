// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Insert × Insert.
//
// Algebra (Ellis & Gibbs 1989 §3.2, adapted to per-path positions):
//
//   case 1: positions in different roots / disjoint at common parent level
//           → a unchanged
//   case 2: a.position lies strictly BEFORE b.position
//           → a unchanged
//   case 3: a.position lies strictly AFTER b.position
//           → a.position shifted forward by total offset width of b.nodes
//   case 4: same position (tie)
//           → aIsStrong ⟹ a unchanged (a wins the tie, lands FIRST)
//             !aIsStrong ⟹ a shifted forward by b.nodes width (b wins, lands FIRST)
//
// TP1 holds because shifting is commutative when the two inserts target
// non-overlapping offsets on the shared parent, and the aIsStrong flag
// guarantees a deterministic tie-break.

import { InsertOperation } from './insertoperation.js';
import type { Operation } from './operation.js';
import type { TransformContext } from './transform.js';
import { transformPositionByInsertion } from './transformhelpers.js';

function insertWidth(op: InsertOperation): number {
	let total = 0;
	for (const n of op.nodes) total += n.offsetSize;
	return total;
}

export function handleInsertInsert(a: Operation, b: Operation, ctx: TransformContext): Operation[] {
	const aIns = a as InsertOperation;
	const bIns = b as InsertOperation;
	if (aIns.nodes.length === 0) return [aIns.clone()];
	if (bIns.nodes.length === 0) return [aIns.clone()];

	const bWidth = insertWidth(bIns);
	// posSticksBefore = aIsStrong: when the two inserts coincide, the stronger
	// side stays put (lands BEFORE b's inserted nodes).
	const newPos = transformPositionByInsertion(aIns.position, bIns.position, bWidth, ctx.aIsStrong);
	if (newPos === aIns.position) return [aIns.clone()];
	return [new InsertOperation(aIns.baseVersion, newPos, [...aIns.nodes], aIns.shouldReceiveAttributes)];
}
