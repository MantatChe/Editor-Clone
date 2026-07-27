// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import { LiveRange } from './liverange.js';
import type { Position } from './position.js';
import { Range } from './range.js';
import { MarkerOperation } from './operation/markeroperation.js';
import type { Operation } from './operation/operation.js';
import { transform } from './operation/transform.js';

export interface MarkerData {
	readonly range: Range;
	readonly affectsData: boolean;
	readonly managedUsingOperations: boolean;
}

export class Marker extends Emitter {
	readonly name: string;
	private _liveRange: LiveRange;
	private _affectsData: boolean;
	private _managedUsingOperations: boolean;
	private _isDestroyed = false;

	constructor(name: string, range: Range, options: { affectsData?: boolean; managedUsingOperations?: boolean } = {}) {
		super();
		this.name = name;
		this._liveRange = new LiveRange(range.start, range.end);
		this._affectsData = options.affectsData ?? false;
		this._managedUsingOperations = options.managedUsingOperations ?? false;
	}

	get affectsData(): boolean {
		this._assertAlive();
		return this._affectsData;
	}

	get managedUsingOperations(): boolean {
		this._assertAlive();
		return this._managedUsingOperations;
	}

	getRange(): Range {
		this._assertAlive();
		return this._liveRange;
	}

	getStart(): Position {
		this._assertAlive();
		return this._liveRange.start;
	}

	getEnd(): Position {
		this._assertAlive();
		return this._liveRange.end;
	}

	/** @internal */
	_updateRange(range: Range): void {
		this._assertAlive();
		this._liveRange.detach();
		this._liveRange = new LiveRange(range.start, range.end);
	}

	/** @internal */
	_updateOptions(options: { affectsData: boolean; managedUsingOperations: boolean }): void {
		this._assertAlive();
		this._affectsData = options.affectsData;
		this._managedUsingOperations = options.managedUsingOperations;
	}

	/** @internal */
	_fireChangeRange(oldRange: Range, newRange: Range, operation: Operation): void {
		this._assertAlive();
		this.fire('change:range', oldRange, newRange, operation);
	}

	/** @internal */
	_fireChangeContent(operation: Operation): void {
		this._assertAlive();
		this.fire('change:content', operation);
	}

	/** @internal */
	_getData(): MarkerData {
		this._assertAlive();
		return {
			range: this._liveRange,
			affectsData: this._affectsData,
			managedUsingOperations: this._managedUsingOperations,
		};
	}

	/** @internal */
	_fireChangeData(oldData: MarkerData, newData: MarkerData, operation: Operation | null): void {
		this._assertAlive();
		this.fire('change:data', oldData, newData, operation);
	}

	/** @internal */
	_destroy(): void {
		if (this._isDestroyed) return;
		this._isDestroyed = true;
		this._liveRange.detach();
		this.stopListening();
	}

	private _assertAlive(): void {
		if (this._isDestroyed) {
			throw new Error(`marker-destroyed: Marker '${this.name}' has been removed.`);
		}
	}
}

export class MarkerCollection extends Emitter {
	private readonly _markers = new Map<string, Marker>();

	has(name: string): boolean {
		return this._markers.has(name);
	}

	get(name: string): Marker | undefined {
		return this._markers.get(name);
	}

	*getAll(): IterableIterator<Marker> {
		for (const m of this._markers.values()) yield m;
	}

	/** @internal */
	_set(
		name: string,
		range: Range,
		options: { affectsData?: boolean; managedUsingOperations?: boolean } = {},
	): Marker {
		const existing = this._markers.get(name);
		const opts = {
			affectsData: options.affectsData ?? existing?.affectsData ?? false,
			managedUsingOperations: options.managedUsingOperations ?? existing?.managedUsingOperations ?? false,
		};
		if (existing) {
			const oldData = existing._getData();
			existing._updateOptions(opts);
			existing._updateRange(range);
			const newData = existing._getData();
			if (
				oldData.affectsData !== newData.affectsData ||
				oldData.managedUsingOperations !== newData.managedUsingOperations ||
				!oldData.range.isEqual(newData.range)
			) {
				existing._fireChangeData(oldData, newData, null);
			}
			this.fire(`update:${name}`, existing);
			return existing;
		}
		const marker = new Marker(name, range, opts);
		this._markers.set(name, marker);
		this.fire(`update:${name}`, marker);
		return marker;
	}

	/** @internal */
	_remove(name: string): boolean {
		const marker = this._markers.get(name);
		if (!marker) return false;
		marker._destroy();
		this._markers.delete(name);
		this.fire(`update:${name}`, null);
		return true;
	}

	/**
	 * @internal Keep marker ranges live after a model operation mutates the
	 * document tree. MarkerOperation itself already carries the target range, so
	 * only structural/content operations are projected through the OT matrix.
	 */
	_transformByOperation(op: Operation): void {
		if (op instanceof MarkerOperation) return;

		for (const marker of [...this._markers.values()]) {
			const currentRange = marker.getRange();
			const contentChangedBeforeTransform = operationChangesContentInRange(op, currentRange);
			const markerOp = new MarkerOperation(
				op.baseVersion,
				marker.name,
				currentRange,
				currentRange,
				marker.affectsData,
				this,
			);
			const [transformed] = transform(markerOp, op, { aIsStrong: true });
			if (!(transformed instanceof MarkerOperation)) continue;

			if (!transformed.newRange) {
				// Non-data markers (for example a UI selection marker) must survive
				// removal of the content they covered.  The OT transform quite
				// correctly reports a collapsed range as deleted, but only data
				// markers are allowed to disappear with their content.
				const collapsedRange = markerCollapseRangeAfterRemoval(op, marker);
				if (collapsedRange) {
					const updated = this._set(marker.name, collapsedRange, {
						affectsData: marker.affectsData,
						managedUsingOperations: marker.managedUsingOperations,
					});
					updated._fireChangeRange(currentRange, collapsedRange, op);
					updated._fireChangeContent(op);
					continue;
				}
				this._remove(marker.name);
				continue;
			}
			if (!isResolvableRange(transformed.newRange)) {
				this._remove(marker.name);
				continue;
			}
			const contentChanged =
				contentChangedBeforeTransform ||
				operationChangesContentInRange(op, transformed.newRange) ||
				rangeEndpointStayedFixed(currentRange, transformed.newRange);
			if (!transformed.newRange.isEqual(currentRange)) {
				const updated = this._set(marker.name, transformed.newRange, {
					affectsData: marker.affectsData,
					managedUsingOperations: marker.managedUsingOperations,
				});
				updated._fireChangeRange(currentRange, transformed.newRange, op);
				if (contentChanged) updated._fireChangeContent(op);
				continue;
			}
			if (contentChanged) marker._fireChangeContent(op);
		}
	}
}

function isResolvableRange(range: Range): boolean {
	try {
		void range.start.parent;
		void range.end.parent;
		return true;
	} catch (error) {
		if (error instanceof RangeError) return false;
		throw error;
	}
}

function operationChangesContentInRange(op: Operation, markerRange: Range): boolean {
	const touched = operationTouchedRanges(op);
	return touched.some(range => rangesOverlapOrTouch(markerRange, range));
}

function operationTouchedRanges(op: Operation): Range[] {
	const typed = op as Operation & {
		readonly position?: Position;
		readonly sourcePosition?: Position;
		readonly targetPosition?: Position;
		readonly splitPosition?: Position;
		readonly range?: Range;
		readonly howMany?: number;
		readonly nodes?: Array<{ readonly offsetSize: number }>;
	};

	switch (op.type) {
		case 'insert': {
			if (!typed.position) return [];
			const length = typed.nodes?.reduce((sum, node) => sum + node.offsetSize, 0) ?? 0;
			return [new Range(typed.position, typed.position.getShiftedBy(Math.max(1, length)))];
		}
		case 'remove':
		case 'reinsert': {
			if (!typed.sourcePosition || typeof typed.howMany !== 'number') return [];
			return [new Range(typed.sourcePosition, typed.sourcePosition.getShiftedBy(Math.max(1, typed.howMany)))];
		}
		case 'move': {
			const ranges: Range[] = [];
			if (typed.sourcePosition && typeof typed.howMany === 'number') {
				ranges.push(new Range(typed.sourcePosition, typed.sourcePosition.getShiftedBy(Math.max(1, typed.howMany))));
			}
			if (typed.targetPosition) ranges.push(new Range(typed.targetPosition, typed.targetPosition.getShiftedBy(1)));
			return ranges;
		}
		case 'attribute':
			return typed.range ? [typed.range] : [];
		case 'rename':
			return typed.position ? [new Range(typed.position, typed.position.getShiftedBy(1))] : [];
		case 'split':
			return typed.splitPosition ? [new Range(typed.splitPosition, typed.splitPosition.getShiftedBy(1))] : [];
		case 'merge':
			return typed.sourcePosition ? [new Range(typed.sourcePosition, typed.sourcePosition.getShiftedBy(1))] : [];
		default:
			return [];
	}
}

function rangesOverlapOrTouch(a: Range, b: Range): boolean {
	if (a.root !== b.root) return false;
	return a.getIntersection(b) !== null;
}

function rangeEndpointStayedFixed(before: Range, after: Range): boolean {
	return before.start.isEqual(after.start) || before.end.isEqual(after.end);
}

function markerCollapseRangeAfterRemoval(op: Operation, marker: Marker): Range | null {
	if (marker.affectsData || (op.type !== 'remove' && op.type !== 'reinsert')) return null;
	const sourcePosition = (op as Operation & { readonly sourcePosition?: Position }).sourcePosition;
	if (!sourcePosition) return null;
	try {
		void sourcePosition.parent;
		return new Range(sourcePosition, sourcePosition);
	} catch (error) {
		if (error instanceof RangeError) return null;
		throw error;
	}
}
