// SPDX-License-Identifier: MIT
//
// Tier B file (LICENSE-POLICY.md §6.2): 8% similarity threshold.
//
// Phase 13 structural OT handlers.  This module deliberately keeps the
// P0-S04b handlers untouched and fills the cells that were deferred until the
// collaboration-foundations phase: move/reinsert, split/merge, rename,
// root-attribute, detach, and their interactions with marker/attribute ranges.

import { Position } from '../position.js';
import { Range } from '../range.js';
import { AttributeOperation } from './attributeoperation.js';
import { DetachOperation } from './detachoperation.js';
import { InsertOperation } from './insertoperation.js';
import { MarkerOperation } from './markeroperation.js';
import { MergeOperation } from './mergeoperation.js';
import { MoveOperation } from './moveoperation.js';
import { NoOperation } from './nooperation.js';
import type { Operation } from './operation.js';
import { ReinsertOperation } from './reinsertoperation.js';
import { RemoveOperation } from './removeoperation.js';
import { RenameOperation } from './renameoperation.js';
import { RootAttributeOperation } from './rootattributeoperation.js';
import { SplitOperation } from './splitoperation.js';
import type { TransformContext } from './transform.js';
import {
	sameParentPath,
	sameRoot,
	transformPositionByDeletion,
	transformPositionByInsertion,
} from './transformhelpers.js';

interface PositionTransformOptions {
	readonly sticksBefore: boolean;
	readonly includeMovedStart?: boolean;
}

type DeletionLike = RemoveOperation | DetachOperation;
type MoveLike = MoveOperation | ReinsertOperation;

function lastOffset(path: readonly number[]): number {
	return path[path.length - 1]!;
}

function withLastOffset(pos: Position, offset: number): Position {
	const path = pos.path.slice();
	path[path.length - 1] = Math.max(0, offset);
	return new Position(pos.root, path, pos.stickiness);
}

function pathStartsWith(path: readonly number[], prefix: readonly number[]): boolean {
	if (path.length < prefix.length) return false;
	for (let i = 0; i < prefix.length; i++) {
		if (path[i] !== prefix[i]) return false;
	}
	return true;
}

function sameParentPrefix(pos: Position, ref: Position): boolean {
	if (pos.root !== ref.root) return false;
	if (pos.path.length < ref.path.length) return false;
	for (let i = 0; i < ref.path.length - 1; i++) {
		if (pos.path[i] !== ref.path[i]) return false;
	}
	return true;
}

function flatEnd(start: Position, width: number): Position {
	return withLastOffset(start, lastOffset(start.path) + Math.max(0, width));
}

function insertWidth(op: InsertOperation): number {
	let width = 0;
	for (const node of op.nodes) width += node.offsetSize;
	return width;
}

function isDeletionLike(op: Operation): op is DeletionLike {
	return op instanceof RemoveOperation || op instanceof DetachOperation;
}

function isMoveLike(op: Operation): op is MoveLike {
	return op instanceof MoveOperation;
}

function deletionSource(op: DeletionLike): Position {
	return op.sourcePosition;
}

function deletionWidth(op: DeletionLike): number {
	return op.howMany;
}

function deletionCoversNodeStart(op: DeletionLike, pos: Position): boolean {
	if (!sameParentPath(pos, op.sourcePosition)) return false;
	const at = lastOffset(pos.path);
	const start = lastOffset(op.sourcePosition.path);
	return at >= start && at < start + op.howMany;
}

function deletionCoversSubtreePosition(op: DeletionLike, pos: Position): boolean {
	if (!sameParentPrefix(pos, op.sourcePosition)) return false;
	const at = pos.path[op.sourcePosition.path.length - 1]!;
	const start = lastOffset(op.sourcePosition.path);
	const end = start + op.howMany;
	return (at > start && at < end) || (pos.path.length > op.sourcePosition.path.length && at >= start && at < end);
}

function insideMovedRange(
	pos: Position,
	source: Position,
	width: number,
	includeStart: boolean,
): { delta: number; tail: readonly number[] } | null {
	if (!sameParentPrefix(pos, source)) return null;
	const level = source.path.length - 1;
	const at = pos.path[level]!;
	const start = source.path[level]!;
	const end = start + width;
	const isDeepInsideFirstNode = pos.path.length > source.path.length && at === start;
	const isInterior = at > start && at < end;
	const isIncludedStart = includeStart && at === start;
	if (!isInterior && !isDeepInsideFirstNode && !isIncludedStart) return null;
	if (at >= end) return null;
	return {
		delta: Math.max(0, at - start),
		tail: pos.path.slice(source.path.length),
	};
}

function mapIntoInsertionTarget(pos: Position, target: Position, delta: number, tail: readonly number[]): Position {
	const targetPath = target.path.slice();
	targetPath[targetPath.length - 1] = lastOffset(targetPath) + delta;
	return new Position(target.root, [...targetPath, ...tail], pos.stickiness);
}

function transformPositionByMove(pos: Position, move: MoveLike, options: PositionTransformOptions): Position {
	if (!sameRoot(pos, move.sourcePosition)) return pos;

	const moved = insideMovedRange(pos, move.sourcePosition, move.howMany, options.includeMovedStart === true);
	const targetAfterRemoval = transformPositionByDeletion(move.targetPosition, move.sourcePosition, move.howMany);
	if (moved) return mapIntoInsertionTarget(pos, targetAfterRemoval, moved.delta, moved.tail);

	const afterRemoval = transformPositionByDeletion(pos, move.sourcePosition, move.howMany);
	return transformPositionByInsertion(afterRemoval, targetAfterRemoval, move.howMany, options.sticksBefore);
}

function transformPositionBySplit(pos: Position, split: SplitOperation, options: PositionTransformOptions): Position {
	if (pos.root !== split.splitPosition.root) return pos;

	const splitParentPath = split.splitPosition.path.slice(0, -1);
	if (pathStartsWith(pos.path, splitParentPath) && pos.path.length >= split.splitPosition.path.length) {
		const level = split.splitPosition.path.length - 1;
		const at = pos.path[level]!;
		const splitAt = split.splitPosition.path[level]!;
		const belongsToRight = at > splitAt || (at === splitAt && !options.sticksBefore);
		if (belongsToRight) {
			const innerOffset = Math.max(0, at - splitAt);
			return new Position(
				split.insertionPosition.root,
				[...split.insertionPosition.path, innerOffset, ...pos.path.slice(split.splitPosition.path.length)],
				pos.stickiness,
			);
		}
	}

	return transformPositionByInsertion(pos, split.insertionPosition, 1, options.sticksBefore);
}

function transformPositionByMerge(pos: Position, merge: MergeOperation, options: PositionTransformOptions): Position {
	if (pos.root !== merge.sourcePosition.root) return pos;

	const rightPath = merge.sourcePosition.path;
	if (pathStartsWith(pos.path, rightPath)) {
		if (pos.path.length > rightPath.length) {
			const rightInnerPath = pos.path.slice(rightPath.length);
			const targetPath = merge.targetPosition.path.slice();
			targetPath[targetPath.length - 1] = lastOffset(targetPath) + rightInnerPath[0]!;
			return new Position(merge.targetPosition.root, [...targetPath, ...rightInnerPath.slice(1)], pos.stickiness);
		}
		if (!options.sticksBefore && pos.path.length === rightPath.length) {
			return new Position(merge.targetPosition.root, merge.targetPosition.path, pos.stickiness);
		}
	}

	return transformPositionByDeletion(pos, merge.deletionPosition, 1);
}

function transformPositionByOperation(
	pos: Position,
	op: Operation,
	ctx: TransformContext,
	options: PositionTransformOptions,
): Position {
	if (op instanceof InsertOperation) {
		return transformPositionByInsertion(pos, op.position, insertWidth(op), options.sticksBefore);
	}
	if (isDeletionLike(op)) {
		return transformPositionByDeletion(pos, deletionSource(op), deletionWidth(op));
	}
	if (isMoveLike(op)) {
		return transformPositionByMove(pos, op, options);
	}
	if (op instanceof SplitOperation) {
		return transformPositionBySplit(pos, op, options);
	}
	if (op instanceof MergeOperation) {
		return transformPositionByMerge(pos, op, options);
	}
	// Attribute, marker, rename, root-attribute, and noop do not shift paths.
	void ctx;
	return pos;
}

function transformedFlatWidth(
	start: Position,
	width: number,
	against: Operation,
	ctx: TransformContext,
): { start: Position; howMany: number } | null {
	const end = flatEnd(start, width);
	const newStart = transformPositionByOperation(start, against, ctx, { sticksBefore: false });
	const newEnd = transformPositionByOperation(end, against, ctx, { sticksBefore: true });
	if (newStart.root !== newEnd.root) return null;
	if (!sameParentPath(newStart, newEnd)) return { start: newStart, howMany: width };
	const howMany = lastOffset(newEnd.path) - lastOffset(newStart.path);
	if (howMany <= 0) return null;
	return { start: newStart, howMany };
}

function transformRange(
	range: Range,
	against: Operation,
	ctx: TransformContext,
	startSticksBefore: boolean,
	endSticksBefore: boolean,
): Range | null {
	const start = transformPositionByOperation(range.start, against, ctx, { sticksBefore: startSticksBefore });
	const end = transformPositionByOperation(range.end, against, ctx, { sticksBefore: endSticksBefore });
	if (start.root !== end.root) return null;
	if (start.isAfter(end) || start.isEqual(end)) return null;
	return new Range(start, end);
}

function operationDeletesNodeAt(op: Operation, pos: Position): boolean {
	if (isDeletionLike(op)) return deletionCoversNodeStart(op, pos);
	if (op instanceof MergeOperation) return pos.isEqual(op.sourcePosition);
	return false;
}

function operationDeletesSubtreePosition(op: Operation, pos: Position): boolean {
	if (isDeletionLike(op)) return deletionCoversSubtreePosition(op, pos);
	if (op instanceof MergeOperation) return pathStartsWith(pos.path, op.sourcePosition.path);
	return false;
}

function cloneMoveLike(op: MoveLike, sourcePosition: Position, howMany: number, targetPosition: Position): MoveLike {
	if (op instanceof ReinsertOperation || op.type === 'reinsert') {
		return new ReinsertOperation(op.baseVersion, sourcePosition, howMany, targetPosition);
	}
	return new MoveOperation(op.baseVersion, sourcePosition, howMany, targetPosition);
}

function transformInsertion(a: InsertOperation, b: Operation, ctx: TransformContext): Operation[] {
	const position = transformPositionByOperation(a.position, b, ctx, { sticksBefore: ctx.aIsStrong });
	if (position === a.position) return [a.clone()];
	return [new InsertOperation(a.baseVersion, position, [...a.nodes], a.shouldReceiveAttributes)];
}

function transformDeletion(a: DeletionLike, b: Operation, ctx: TransformContext): Operation[] {
	const transformed = transformedFlatWidth(a.sourcePosition, a.howMany, b, ctx);
	if (!transformed) return [new NoOperation(a.baseVersion)];
	if (a instanceof RemoveOperation) {
		return [new RemoveOperation(a.baseVersion, transformed.start, transformed.howMany, a.targetPosition)];
	}
	return [new DetachOperation(a.baseVersion, transformed.start, transformed.howMany)];
}

function transformMove(a: MoveLike, b: Operation, ctx: TransformContext): Operation[] {
	if (
		isMoveLike(b) &&
		sameParentPath(a.sourcePosition, b.sourcePosition) &&
		lastOffset(a.sourcePosition.path) === lastOffset(b.sourcePosition.path) &&
		a.howMany === b.howMany
	) {
		if (!ctx.aIsStrong) return [new NoOperation(a.baseVersion)];
		const sourcePosition = transformPositionByOperation(a.sourcePosition, b, ctx, {
			sticksBefore: true,
			includeMovedStart: true,
		});
		const targetPosition = transformPositionByOperation(a.targetPosition, b, ctx, {
			sticksBefore: ctx.aIsStrong,
		});
		return [cloneMoveLike(a, sourcePosition, a.howMany, targetPosition)];
	}
	const transformed = transformedFlatWidth(a.sourcePosition, a.howMany, b, ctx);
	if (!transformed) return [new NoOperation(a.baseVersion)];
	const targetPosition = transformPositionByOperation(a.targetPosition, b, ctx, { sticksBefore: ctx.aIsStrong });
	return [cloneMoveLike(a, transformed.start, transformed.howMany, targetPosition)];
}

function transformAttribute(a: AttributeOperation, b: Operation, ctx: TransformContext): Operation[] {
	const range = transformRange(a.range, b, ctx, false, true);
	if (!range) return [new NoOperation(a.baseVersion)];
	return [new AttributeOperation(a.baseVersion, range, a.key, a.oldValue, a.newValue)];
}

function transformMarker(a: MarkerOperation, b: Operation, ctx: TransformContext): Operation[] {
	if (!a.newRange) return [a.clone()];
	const newRange = transformRange(a.newRange, b, ctx, true, false);
	return [new MarkerOperation(a.baseVersion, a.name, a.oldRange, newRange, a.affectsData, a.markers)];
}

function transformRename(a: RenameOperation, b: Operation, ctx: TransformContext): Operation[] {
	if (b instanceof RenameOperation && a.position.isEqual(b.position)) {
		if (a.newName === b.newName) return [a.clone()];
		return ctx.aIsStrong ? [a.clone()] : [new NoOperation(a.baseVersion)];
	}
	if (operationDeletesNodeAt(b, a.position)) return [new NoOperation(a.baseVersion)];
	const position = transformPositionByOperation(a.position, b, ctx, {
		sticksBefore: !(b instanceof InsertOperation),
		includeMovedStart: true,
	});
	if (position === a.position) return [a.clone()];
	return [new RenameOperation(a.baseVersion, position, a.oldName, a.newName)];
}

function transformSplit(a: SplitOperation, b: Operation, ctx: TransformContext): Operation[] {
	if (operationDeletesSubtreePosition(b, a.splitPosition)) return [new NoOperation(a.baseVersion)];
	const splitPosition = transformPositionByOperation(a.splitPosition, b, ctx, { sticksBefore: true });
	const insertionPosition = transformPositionByOperation(a.insertionPosition, b, ctx, {
		sticksBefore: ctx.aIsStrong,
	});
	const graveyardPosition = a.graveyardPosition
		? transformPositionByOperation(a.graveyardPosition, b, ctx, { sticksBefore: true })
		: undefined;
	return [new SplitOperation(a.baseVersion, splitPosition, a.howMany, insertionPosition, graveyardPosition)];
}

function transformMerge(a: MergeOperation, b: Operation, ctx: TransformContext): Operation[] {
	if (operationDeletesNodeAt(b, a.sourcePosition)) return [new NoOperation(a.baseVersion)];
	const sourcePosition = transformPositionByOperation(a.sourcePosition, b, ctx, { sticksBefore: false });
	const targetPosition = transformPositionByOperation(a.targetPosition, b, ctx, { sticksBefore: true });
	const deletionPosition = transformPositionByOperation(a.deletionPosition, b, ctx, { sticksBefore: false });
	const graveyardPosition = transformPositionByOperation(a.graveyardPosition, b, ctx, { sticksBefore: true });
	return [
		new MergeOperation(
			a.baseVersion,
			sourcePosition,
			a.howMany,
			targetPosition,
			deletionPosition,
			graveyardPosition,
		),
	];
}

function transformRootAttribute(a: RootAttributeOperation, b: Operation, ctx: TransformContext): Operation[] {
	if (!(b instanceof RootAttributeOperation)) return [a.clone()];
	if (a.root !== b.root || a.key !== b.key) return [a.clone()];
	if (Object.is(a.newValue, b.newValue)) return [a.clone()];
	return ctx.aIsStrong ? [a.clone()] : [new NoOperation(a.baseVersion)];
}

export function handleP13Structural(a: Operation, b: Operation, ctx: TransformContext): Operation[] {
	if (a instanceof NoOperation) return [a.clone()];
	if (a instanceof RootAttributeOperation) return transformRootAttribute(a, b, ctx);
	if (a instanceof InsertOperation) return transformInsertion(a, b, ctx);
	if (a instanceof RemoveOperation || a instanceof DetachOperation) return transformDeletion(a, b, ctx);
	if (a instanceof MoveOperation) return transformMove(a, b, ctx);
	if (a instanceof AttributeOperation) return transformAttribute(a, b, ctx);
	if (a instanceof MarkerOperation) return transformMarker(a, b, ctx);
	if (a instanceof RenameOperation) return transformRename(a, b, ctx);
	if (a instanceof SplitOperation) return transformSplit(a, b, ctx);
	if (a instanceof MergeOperation) return transformMerge(a, b, ctx);
	return [a.clone()];
}
