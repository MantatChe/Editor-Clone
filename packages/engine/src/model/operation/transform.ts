// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Operation transform dispatch table.
//
// `transform(a, b, ctx)` returns the rewritten form of `a` such that applying
// it AFTER `b` yields the same final state as applying the original `a` then
// `b` in the opposite order (TP1).
//
// FROZEN as of P0-S04b. The `TransformContext` shape, `transform()` signature,
// and dispatch mechanism MAY NOT change. Optional fields MAY be added to
// `TransformContext` in future slices.

import type { Operation, OpType } from './operation.js';
import { NotYetImplementedError } from './notyetimplementederror.js';

import { handleInsertInsert } from './transform_insert_insert.js';
import { handleInsertRemove, handleRemoveInsert } from './transform_insert_remove.js';
import { handleRemoveRemove } from './transform_remove_remove.js';
import { handleAttributeAttribute } from './transform_attribute_attribute.js';
import {
	handleAttributeInsert,
	handleAttributeRemove,
	handleInsertAttribute,
	handleRemoveAttribute,
} from './transform_attribute_anything.js';
import {
	handleMarkerInsert,
	handleMarkerRemove,
	handleMarkerPassThrough,
	handleAnythingMarker,
} from './transform_marker_anything.js';
import { handleNoopPassThrough } from './transform_nooperation_anything.js';
import { handleP13Structural } from './transform_p13_structural.js';

/**
 * Context bag passed to every handler. FROZEN: only optional fields may be
 * added in future slices.
 */
export interface TransformContext {
	/** Tie-break flag: true iff `a` is from the "stronger" client (caller
	 *  computes via lexicographic compare of client IDs). */
	readonly aIsStrong: boolean;
	/** When transforming overlapping removes, force the weaker side to drop
	 *  completely instead of splitting. Default: false. */
	readonly forceWeakRemove?: boolean;
	/** Future-extensible bag. Never override existing keys; only add. */
	readonly extra?: Readonly<Record<string, unknown>>;
}

export type TransformHandler = (a: Operation, b: Operation, ctx: TransformContext) => Operation[];

const TABLE = new Map<string, TransformHandler>();

function key(typeA: OpType, typeB: OpType): string {
	return `${typeA}|${typeB}`;
}

function reg(typeA: OpType, typeB: OpType, handler: TransformHandler): void {
	const k = key(typeA, typeB);
	if (TABLE.has(k)) {
		throw new Error(`transform: duplicate handler registration for (${typeA}, ${typeB})`);
	}
	TABLE.set(k, handler);
}

// --- Register all P0-S04b handlers ---

reg('insert', 'insert', handleInsertInsert);
reg('insert', 'remove', handleInsertRemove);
reg('remove', 'insert', handleRemoveInsert);
reg('remove', 'remove', handleRemoveRemove);
reg('attribute', 'attribute', handleAttributeAttribute);
reg('attribute', 'insert', handleAttributeInsert);
reg('attribute', 'remove', handleAttributeRemove);
reg('insert', 'attribute', handleInsertAttribute);
reg('remove', 'attribute', handleRemoveAttribute);
reg('marker', 'insert', handleMarkerInsert);
reg('marker', 'remove', handleMarkerRemove);
reg('marker', 'attribute', handleMarkerPassThrough);
reg('marker', 'marker', handleMarkerPassThrough);
reg('insert', 'marker', handleAnythingMarker);
reg('remove', 'marker', handleAnythingMarker);
reg('attribute', 'marker', handleAnythingMarker);

// NoOperation × * and * × NoOperation
const NOOP_PEERS: OpType[] = [
	'insert',
	'remove',
	'attribute',
	'marker',
	'noop',
	'reinsert',
	'move',
	'rename',
	'split',
	'merge',
	'rootAttribute',
	'detach',
];
for (const peer of NOOP_PEERS) {
	reg('noop', peer, handleNoopPassThrough);
	if (peer !== 'noop') reg(peer, 'noop', handleNoopPassThrough);
}

// Phase 13 fills all remaining supported cells without replacing the P0-S04b
// handlers registered above.
const PHASE_13_TYPES: OpType[] = [
	'insert',
	'remove',
	'reinsert',
	'move',
	'attribute',
	'rename',
	'split',
	'merge',
	'marker',
	'rootAttribute',
	'noop',
	'detach',
];

for (const typeA of PHASE_13_TYPES) {
	for (const typeB of PHASE_13_TYPES) {
		const k = key(typeA, typeB);
		if (!TABLE.has(k)) TABLE.set(k, handleP13Structural);
	}
}

/**
 * @internal Test-only inspector for the dispatch table size.
 */
export function _handlerCount(): number {
	return TABLE.size;
}

/**
 * Returns the rewritten form of `a` such that applying it after `b` is
 * equivalent to applying the original `a` then `b` in the opposite order.
 *
 * @throws `NotYetImplementedError` when the (typeA, typeB) cell has no handler.
 */
export function transform(a: Operation, b: Operation, ctx: TransformContext): Operation[] {
	const handler = TABLE.get(key(a.type, b.type));
	if (!handler) throw new NotYetImplementedError(a.type, b.type);
	return handler(a, b, ctx);
}
