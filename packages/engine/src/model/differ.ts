// SPDX-License-Identifier: MIT
//
// Differ: consumes a batch of Operations and produces DiffItems.
//
// DiffItems are UI-targeted descriptions of the net effect of a `change()`
// batch. They are descriptive, NOT executable — consumers like the View layer
// and feature plugins use them to decide which DOM regions to refresh.
//
// ## Coordinate frame contract (M3)
//
// Every `position` and `range` on a `DiffItem` is the original Position the
// generating Operation captured at op-creation time. After multiple ops in
// one batch, a DiffItem's position may resolve to a different node — or be
// out-of-bounds — in the post-batch document. Consumers MUST re-resolve via
// the live tree if they need post-batch coordinates. Frame conversion to
// post-batch coords ships in P0-S07 (Conversion).

import type { Operation } from './operation/operation.js';
import type { InsertOperation } from './operation/insertoperation.js';
import type { RemoveOperation } from './operation/removeoperation.js';
import type { MoveOperation } from './operation/moveoperation.js';
import type { AttributeOperation } from './operation/attributeoperation.js';
import type { MarkerOperation } from './operation/markeroperation.js';
import type { RenameOperation } from './operation/renameoperation.js';
import type { SplitOperation } from './operation/splitoperation.js';
import type { MergeOperation } from './operation/mergeoperation.js';
import type { Node } from './node.js';
import { Element } from './element.js';
import { Text } from './text.js';
import { Position } from './position.js';
import type { Range } from './range.js';

export type DiffItem = DiffItemInsert | DiffItemRemove | DiffItemAttribute | DiffItemMarker;
export type DiffItemAction = 'insert' | 'remove' | 'refresh' | 'rename';

export interface DiffItemInsert {
	type: 'insert';
	action: DiffItemAction;
	position: Position;
	length: number;
	name: string;
	attributes?: Record<string, unknown>;
	before?: DiffItemBefore;
}

export interface DiffItemRemove {
	type: 'remove';
	action: DiffItemAction;
	position: Position;
	length: number;
	name: string;
}

export interface DiffItemBefore {
	readonly name: string;
	readonly attributes?: Record<string, unknown>;
}

export interface DiffItemAttribute {
	type: 'attribute';
	range: Range;
	key: string;
	oldValue: unknown;
	newValue: unknown;
}

export interface DiffItemMarker {
	type: 'marker';
	name: string;
	oldRange: Range | null;
	newRange: Range | null;
	affectsData: boolean;
	oldMarkerData: MarkerDiffData | null;
	newMarkerData: MarkerDiffData | null;
}

export interface MarkerDiffData {
	readonly range: Range | null;
	readonly affectsData: boolean;
}

// ---------------------------------------------------------------------------
// Slot: per-region tracking of net insert/remove/attribute effect
// ---------------------------------------------------------------------------

interface NodeShape {
	readonly name: string;
	readonly offsetSize: number;
}

interface SlotInsert {
	kind: 'insert';
	position: Position;
	parentName: string;
	/** Per-node breakdown so width-aware cancel can slice on node boundaries. */
	nodes: NodeShape[];
	descendantInserts?: DescendantInsert[];
	shouldReceiveAttributes: boolean;
	attributes?: Record<string, unknown>;
	action?: DiffItemAction;
	before?: DiffItemBefore;
}

interface DescendantInsert {
	readonly position: Position;
	readonly length: number;
	readonly name: string;
}

interface SlotRemove {
	kind: 'remove';
	position: Position;
	howMany: number;
	parentName: string;
	name: string;
	action?: DiffItemAction;
}

interface SlotAttribute {
	kind: 'attribute';
	range: Range;
	key: string;
	oldValue: unknown;
	newValue: unknown;
}

type SlotEntry = SlotInsert | SlotRemove | SlotAttribute;

// ---------------------------------------------------------------------------
// Differ
// ---------------------------------------------------------------------------

export class Differ {
	diff(ops: Operation[]): DiffItem[] {
		const slots: SlotEntry[] = [];
		const markers: DiffItemMarker[] = [];

		for (const op of ops) {
			switch (op.type) {
				case 'noop':
					break;
				case 'insert':
					this._processInsert(op as InsertOperation, slots);
					break;
				case 'remove':
					this._processRemove(op as RemoveOperation, slots);
					break;
				case 'move':
					this._processMove(op as MoveOperation, slots);
					break;
				case 'attribute':
					this._processAttribute(op as AttributeOperation, slots);
					break;
				case 'marker':
					this._processMarker(op as MarkerOperation, markers);
					break;
				case 'rename':
					this._processRename(op as RenameOperation, slots);
					break;
				case 'split':
					this._processSplit(op as SplitOperation, slots);
					break;
				case 'merge':
					this._processMerge(op as MergeOperation, slots);
					break;
				default:
					break;
			}
		}

		return this._coalesceAndEmit(slots, markers);
	}

	// ---- processing helpers ----

	private _processInsert(op: InsertOperation, slots: SlotEntry[]): void {
		if (op.nodes.length === 0) return;

		const nodes = op.nodes.map<NodeShape>(n => ({
			name: nodeNameOf(n),
			offsetSize: n.offsetSize,
		}));
		const descendantInserts = collectDescendantInserts(op.nodes);
		const insertWidth = nodes.reduce((s, n) => s + n.offsetSize, 0);
		const parentName = parentNameOf(op.position);

		// Replacement swaps (remove, then insert at the same offset) must NOT
		// cancel. The view/mapper still point at the removed node, so dropping the
		// structural insert leaves follow-up child inserts attached to the old
		// parent (select-all type regression: root text rendered beside a stale
		// paragraph). Insert-then-remove remains cancellable below because it is a
		// true no-op batch-local temporary insertion.
		const isTextNodeSwap = op.nodes.length === 1 && op.nodes[0] instanceof Text;
		const isStructuralNodeSwap = op.nodes.some(node => node instanceof Element);

		// B1: width-aware cancel against a pending Remove at the same position.
		const cancelIdx = slots.findIndex(s => s.kind === 'remove' && s.position.isTouching(op.position));
		if (cancelIdx >= 0 && !isTextNodeSwap && !isStructuralNodeSwap) {
			const removeSlot = slots[cancelIdx] as SlotRemove;
			if (removeSlot.parentName === '$root' && parentName === '$root') {
				slots.push({
					kind: 'insert',
					position: op.position,
					parentName,
					nodes,
					...(descendantInserts.length > 0 ? { descendantInserts } : {}),
					shouldReceiveAttributes: op.shouldReceiveAttributes,
				});
				return;
			}
			const cancelAmount = Math.min(insertWidth, removeSlot.howMany);
			const residualInsertNodes = sliceNodesAfter(nodes, cancelAmount);
			const residualRemoveWidth = removeSlot.howMany - cancelAmount;

			// Only commit the cancel if the insert side splits cleanly on a node
			// boundary. If not (e.g. text-node mid-split), fall through and emit
			// both. Over-emission is correct; under-emission (B1) was the bug.
			const insertSplitsCleanly = residualInsertNodes !== null;
			if (insertSplitsCleanly) {
				if (residualRemoveWidth === 0) {
					slots.splice(cancelIdx, 1);
				} else {
					removeSlot.howMany = residualRemoveWidth;
				}
				if (residualInsertNodes.length > 0) {
					slots.push({
						kind: 'insert',
						position: op.position,
						parentName,
						nodes: residualInsertNodes,
						shouldReceiveAttributes: op.shouldReceiveAttributes,
					});
				}
				return;
			}
		}

		slots.push({
			kind: 'insert',
			position: op.position,
			parentName,
			nodes,
			...(descendantInserts.length > 0 ? { descendantInserts } : {}),
			shouldReceiveAttributes: op.shouldReceiveAttributes,
		});
	}

	private _processRemove(op: RemoveOperation, slots: SlotEntry[]): void {
		if (op.howMany === 0) return;

		// B1: width-aware cancel against a pending Insert at the same position.
		const cancelIdx = slots.findIndex(s => s.kind === 'insert' && s.position.isTouching(op.sourcePosition));
		if (cancelIdx >= 0) {
			const insertSlot = slots[cancelIdx] as SlotInsert;
			const insertWidth = insertSlot.nodes.reduce((s, n) => s + n.offsetSize, 0);
			const cancelAmount = Math.min(insertWidth, op.howMany);
			const residualInsertNodes = sliceNodesAfter(insertSlot.nodes, cancelAmount);
			const residualRemoveWidth = op.howMany - cancelAmount;

			const insertSplitsCleanly = residualInsertNodes !== null;
			if (insertSplitsCleanly) {
				if (residualInsertNodes.length === 0) {
					slots.splice(cancelIdx, 1);
				} else {
					insertSlot.nodes = residualInsertNodes;
					delete insertSlot.descendantInserts;
				}
				if (residualRemoveWidth > 0) {
					slots.push({
						kind: 'remove',
						position: op.sourcePosition,
						howMany: residualRemoveWidth,
						parentName: parentNameOf(op.sourcePosition),
						name: removedNodeNameOf(op),
					});
				}
				return;
			}
		}

		slots.push({
			kind: 'remove',
			position: op.sourcePosition,
			howMany: op.howMany,
			parentName: parentNameOf(op.sourcePosition),
			name: removedNodeNameOf(op),
		});
	}

	private _processMove(op: MoveOperation, slots: SlotEntry[]): void {
		// Source-side: looks like a remove.
		const srcCancelIdx = slots.findIndex(s => s.kind === 'insert' && s.position.isTouching(op.sourcePosition));
		if (srcCancelIdx >= 0) {
			slots.splice(srcCancelIdx, 1);
		} else {
			slots.push({
				kind: 'remove',
				position: op.sourcePosition,
				howMany: op.howMany,
				parentName: parentNameOf(op.sourcePosition),
				name: firstNodeNameAt(op.sourcePosition),
			});
		}

		// Target-side: looks like an insert. M2 fix — resolve the actual moved
		// nodes from the target parent post-execution rather than fabricating
		// from the source parent name. For same-parent moves where the target
		// is past the source range, `MoveOperation._execute` decrements the
		// destination offset by `howMany`; replicate that here so we look up
		// the right slot in the live tree.
		const tgtCancelIdx = slots.findIndex(s => s.kind === 'remove' && s.position.isTouching(op.targetPosition));
		if (tgtCancelIdx >= 0) {
			slots.splice(tgtCancelIdx, 1);
		} else {
			const effectiveTarget = effectiveMoveTarget(op);
			const targetNodes = resolveNodesFrom(effectiveTarget.parent, effectiveTarget.offset, op.howMany);
			slots.push({
				kind: 'insert',
				position: op.targetPosition,
				parentName: parentNameOf(op.targetPosition),
				nodes: targetNodes,
				shouldReceiveAttributes: false,
			});
		}
	}

	private _processAttribute(op: AttributeOperation, slots: SlotEntry[]): void {
		// Same-range exact merge: same key, same range → last write wins.
		const sameRange = slots.find(
			(s): s is SlotAttribute => s.kind === 'attribute' && s.range.isEqual(op.range) && s.key === op.key,
		);
		if (sameRange) {
			sameRange.newValue = op.newValue;
			return;
		}

		// M4: adjacent-range merge when same key + same newValue produced a
		// contiguous run. This is a perf/UX coalesce; correctness is unaffected
		// either way (view can apply both ranges separately without harm).
		const adjacent = slots.find(
			(s): s is SlotAttribute =>
				s.kind === 'attribute' &&
				s.key === op.key &&
				s.newValue === op.newValue &&
				(s.range.end.isEqual(op.range.start) || op.range.end.isEqual(s.range.start)),
		);
		if (adjacent) {
			const merged = adjacent.range.end.isEqual(op.range.start)
				? rangeUnion(adjacent.range, op.range)
				: rangeUnion(op.range, adjacent.range);
			adjacent.range = merged;
			return;
		}

		slots.push({
			kind: 'attribute',
			range: op.range,
			key: op.key,
			oldValue: op.oldValue,
			newValue: op.newValue,
		});
	}

	private _processRename(op: RenameOperation, slots: SlotEntry[]): void {
		slots.push({
			kind: 'remove',
			position: op.position,
			howMany: 1,
			parentName: parentNameOf(op.position),
			name: op.oldName,
			action: 'rename',
		});
		slots.push({
			kind: 'insert',
			position: op.position,
			parentName: parentNameOf(op.position),
			nodes: [{ name: op.newName, offsetSize: 1 }],
			shouldReceiveAttributes: false,
			action: 'rename',
			before: { name: op.oldName },
		});
	}

	private _processSplit(op: SplitOperation, slots: SlotEntry[]): void {
		const left = op.splitPosition.parent;
		if (!(left instanceof Element)) return;

		if (op.howMany > 0) {
			slots.push({
				kind: 'remove',
				position: op.splitPosition,
				howMany: op.howMany,
				parentName: left.name,
				name: firstNodeNameAt(op.splitPosition),
			});
		}

		const right = op.insertionPosition.nodeAfter;
		slots.push({
			kind: 'insert',
			position: op.insertionPosition,
			parentName: parentNameOf(op.insertionPosition),
			nodes: [
				{
					name: right instanceof Element ? right.name : left.name,
					offsetSize: 1,
				},
			],
			shouldReceiveAttributes: false,
		});
	}

	private _processMerge(op: MergeOperation, slots: SlotEntry[]): void {
		const parent = op.sourcePosition.parent;
		const left = op.sourcePosition.nodeBefore;
		if (!(left instanceof Element)) return;

		const leftPosition = Position.fromParentAndOffset(
			parent,
			left.startOffset ?? Math.max(0, op.sourcePosition.offset - 1),
		);

		// Refresh the left block as a whole so children moved from the right
		// sibling are rendered under their new parent even if their old view
		// nodes are still mapper-bound under the soon-to-be-removed right block.
		slots.push({
			kind: 'remove',
			position: leftPosition,
			howMany: 1,
			parentName: parentNameOf(leftPosition),
			name: left.name,
			action: 'refresh',
		});
		slots.push({
			kind: 'insert',
			position: leftPosition,
			parentName: parentNameOf(leftPosition),
			nodes: [{ name: left.name, offsetSize: 1 }],
			shouldReceiveAttributes: false,
			action: 'refresh',
			before: { name: left.name },
		});
		slots.push({
			kind: 'remove',
			position: op.sourcePosition,
			howMany: 1,
			parentName: parentNameOf(op.sourcePosition),
			name: firstNodeNameAt(op.sourcePosition),
		});
	}

	private _processMarker(op: MarkerOperation, markers: DiffItemMarker[]): void {
		markers.push({
			type: 'marker',
			name: op.name,
			oldRange: op.oldRange,
			newRange: op.newRange,
			affectsData: op.affectsData,
			oldMarkerData: op.oldRange
				? {
						range: op.oldRange,
						affectsData: op.oldAffectsData ?? op.affectsData,
					}
				: null,
			newMarkerData: op.newRange
				? {
						range: op.newRange,
						affectsData: op.affectsData,
					}
				: null,
		});
	}

	// ---- coalesce and emit ----

	private _coalesceAndEmit(slots: SlotEntry[], markers: DiffItemMarker[]): DiffItem[] {
		const items: DiffItem[] = [];

		// M1: emit in document order. Same root sorts by offset; cross-root
		// sorts by root name (stable, deterministic).
		const sorted = slots.slice().sort(compareSlots);

		for (const slot of sorted) {
			switch (slot.kind) {
				case 'insert':
					this._emitInsert(slot, items);
					break;
				case 'remove':
					this._emitRemove(slot, items);
					break;
				case 'attribute':
					this._emitAttribute(slot, items);
					break;
			}
		}

		items.push(...markers);
		return items;
	}

	private _emitInsert(slot: SlotInsert, items: DiffItem[]): void {
		const totalLen = slot.nodes.reduce((s, n) => s + n.offsetSize, 0);
		const name = slot.nodes[0]?.name ?? '$unknown';

		items.push({
			type: 'insert',
			action: slot.action ?? 'insert',
			position: slot.position,
			length: totalLen,
			name,
			...(slot.attributes ? { attributes: slot.attributes } : {}),
			...(slot.before ? { before: slot.before } : {}),
		});
		for (const descendant of slot.descendantInserts ?? []) {
			items.push({
				type: 'insert',
				action: 'insert',
				position: descendant.position,
				length: descendant.length,
				name: descendant.name,
			});
		}
	}

	private _emitRemove(slot: SlotRemove, items: DiffItem[]): void {
		items.push({
			type: 'remove',
			action: slot.action ?? 'remove',
			position: slot.position,
			length: slot.howMany,
			name: slot.name,
		});
	}

	private _emitAttribute(slot: SlotAttribute, items: DiffItem[]): void {
		if (slot.oldValue === slot.newValue) return;
		items.push({
			type: 'attribute',
			range: slot.range,
			key: slot.key,
			oldValue: slot.oldValue,
			newValue: slot.newValue,
		});
	}
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function nodeNameOf(node: Node): string {
	if (node instanceof Element) return node.name;
	return '$text';
}

function collectDescendantInserts(nodes: readonly Node[]): DescendantInsert[] {
	const out: DescendantInsert[] = [];
	for (const node of nodes) collectDescendantInsertsFromNode(node, out);
	return out;
}

function collectDescendantInsertsFromNode(node: Node, out: DescendantInsert[]): void {
	if (!(node instanceof Element)) return;
	for (const child of node.getChildren()) {
		if (!(child instanceof Element)) continue;
		const parent = child.parent;
		if (parent) {
			out.push({
				position: Position.fromParentAndOffset(parent, child.startOffset ?? 0),
				length: child.offsetSize,
				name: child.name,
			});
		}
		collectDescendantInsertsFromNode(child, out);
	}
}

function parentNameOf(pos: Position): string {
	try {
		const parent = pos.parent;
		if (parent instanceof Element) return parent.name;
	} catch {
		// Position no longer resolves (e.g. ancestor was removed). Fall back.
	}
	return '$root';
}

function removedNodeNameOf(op: RemoveOperation): string {
	try {
		const removed = op.targetPosition.parent.getChildAtOffset(op.targetPosition.offset);
		if (removed) return nodeNameOf(removed);
	} catch {
		// Fall through to the source-position fallback; positions from older
		// operations can become unresolvable after a multi-op batch.
	}
	return firstNodeNameAt(op.sourcePosition);
}

function firstNodeNameAt(position: Position): string {
	try {
		const parent = position.parent;
		if (!(parent instanceof Element)) return parentNameOf(position);
		const node = parent.getChildAtOffset(position.offset);
		if (node) return nodeNameOf(node);
	} catch {
		// Position may no longer resolve after previous ops in the same batch.
	}
	return parentNameOf(position);
}

/**
 * Slice `nodes` to keep the suffix after `cancelAmount` offset-units have
 * been consumed. Returns `null` if `cancelAmount` does not fall on a node
 * boundary (e.g. mid-text-node split) — callers must then forgo the cancel.
 */
function sliceNodesAfter(nodes: NodeShape[], cancelAmount: number): NodeShape[] | null {
	let consumed = 0;
	for (let i = 0; i < nodes.length; i++) {
		const size = nodes[i]!.offsetSize;
		if (consumed + size > cancelAmount) {
			return null; // mid-node boundary; decline to cancel partially
		}
		consumed += size;
		if (consumed === cancelAmount) {
			return nodes.slice(i + 1);
		}
	}
	return null;
}

/**
 * Walk the live tree at `pos` and collect the next `howMany` offset-units of
 * children. Used by Move processing to discover what was actually moved.
 */
function resolveNodesFrom(parent: Position['parent'] | null, startOffset: number, howMany: number): NodeShape[] {
	if (!parent || !(parent instanceof Element)) return [];
	const out: NodeShape[] = [];
	let consumed = 0;
	let offset = startOffset;
	while (consumed < howMany) {
		const child = parent.getChildAtOffset(offset);
		if (!child) break;
		out.push({ name: nodeNameOf(child), offsetSize: child.offsetSize });
		consumed += child.offsetSize;
		offset += child.offsetSize;
	}
	return out;
}

function effectiveMoveTarget(op: MoveOperation): { parent: Position['parent'] | null; offset: number } {
	try {
		let dst = op.targetPosition.offset;
		if (
			op.sourcePosition.parent === op.targetPosition.parent &&
			op.targetPosition.offset >= op.sourcePosition.offset + op.howMany
		) {
			dst -= op.howMany;
		}
		return { parent: op.targetPosition.parent, offset: dst };
	} catch {
		return { parent: null, offset: 0 };
	}
}

function compareSlots(a: SlotEntry, b: SlotEntry): number {
	const aPos = a.kind === 'attribute' ? a.range.start : a.position;
	const bPos = b.kind === 'attribute' ? b.range.start : b.position;
	const aRoot = (aPos.root as { rootName?: string }).rootName ?? '';
	const bRoot = (bPos.root as { rootName?: string }).rootName ?? '';
	if (aRoot !== bRoot) return aRoot.localeCompare(bRoot);
	const len = Math.min(aPos.path.length, bPos.path.length);
	for (let i = 0; i < len; i++) {
		const da = aPos.path[i]! - bPos.path[i]!;
		if (da !== 0) return da;
	}
	return aPos.path.length - bPos.path.length;
}

function rangeUnion(left: Range, right: Range): Range {
	const RangeClass = left.constructor as new (start: Position, end: Position) => Range;
	return new RangeClass(left.start, right.end);
}
