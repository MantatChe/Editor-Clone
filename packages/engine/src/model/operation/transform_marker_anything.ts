// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Marker × {Insert, Remove, Attribute}.
//
// Marker ops carry a `newRange: Range | null`. Transforming a marker op
// against another op means applying that op's position-shifting rule to the
// marker's range start/end. Attribute ops never move positions, so against
// Attribute the marker is a pass-through.
//
// If after shifting the range becomes degenerate (start.isEqual(end) AND the
// collapse point lies inside a now-deleted region — i.e., the deletion
// collapsed both endpoints to the same point), the marker is deleted
// (returned with newRange=null).

import { Range } from '../range.js';
import type { InsertOperation } from './insertoperation.js';
import type { RemoveOperation } from './removeoperation.js';
import { MarkerOperation } from './markeroperation.js';
import type { Operation } from './operation.js';
import type { TransformContext } from './transform.js';
import { transformPositionByDeletion, transformPositionByInsertion } from './transformhelpers.js';

function insertWidth(op: InsertOperation): number {
	let total = 0;
	for (const n of op.nodes) total += n.offsetSize;
	return total;
}

export function handleMarkerInsert(a: Operation, b: Operation, _ctx: TransformContext): Operation[] {
	const aMark = a as MarkerOperation;
	const bIns = b as InsertOperation;
	if (!aMark.newRange) return [aMark.clone()];
	if (bIns.nodes.length === 0) return [aMark.clone()];
	const w = insertWidth(bIns);
	const newStart = transformPositionByInsertion(aMark.newRange.start, bIns.position, w, /* sticksBefore */ true);
	const newEnd = transformPositionByInsertion(aMark.newRange.end, bIns.position, w, /* sticksBefore */ false);
	if (newStart === aMark.newRange.start && newEnd === aMark.newRange.end) return [aMark.clone()];
	const newRange = new Range(newStart, newEnd);
	return [
		new MarkerOperation(aMark.baseVersion, aMark.name, aMark.oldRange, newRange, aMark.affectsData, aMark.markers),
	];
}

export function handleMarkerRemove(a: Operation, b: Operation, _ctx: TransformContext): Operation[] {
	const aMark = a as MarkerOperation;
	const bRem = b as RemoveOperation;
	if (!aMark.newRange) return [aMark.clone()];
	if (bRem.howMany === 0) return [aMark.clone()];
	const newStart = transformPositionByDeletion(aMark.newRange.start, bRem.sourcePosition, bRem.howMany);
	const newEnd = transformPositionByDeletion(aMark.newRange.end, bRem.sourcePosition, bRem.howMany);
	if (aMark.newRange.isCollapsed) {
		const newRange = new Range(newStart, newEnd);
		return [
			new MarkerOperation(aMark.baseVersion, aMark.name, aMark.oldRange, newRange, aMark.affectsData, aMark.markers),
		];
	}
	if (newStart.isEqual(newEnd)) {
		// Range collapsed; mark for deletion.
		return [
			new MarkerOperation(aMark.baseVersion, aMark.name, aMark.oldRange, null, aMark.affectsData, aMark.markers),
		];
	}
	const newRange = new Range(newStart, newEnd);
	return [
		new MarkerOperation(aMark.baseVersion, aMark.name, aMark.oldRange, newRange, aMark.affectsData, aMark.markers),
	];
}

export function handleMarkerPassThrough(a: Operation): Operation[] {
	return [a.clone()];
}

// {Insert, Remove, Attribute} × Marker — the data op is unaffected by a marker.
export function handleAnythingMarker(a: Operation): Operation[] {
	return [a.clone()];
}
