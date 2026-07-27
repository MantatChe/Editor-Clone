// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import type { Element } from './element.js';
import { Node } from './node.js';
import { Position } from './position.js';
import { Range } from './range.js';

export interface SelectionPlaceOptions {
	backward?: boolean;
}

export type SelectionSetTarget = Range | Range[] | Position | { node: Node; offset?: number } | Selection | null;

export class Selection extends Emitter {
	private _ranges: Range[] = [];
	private _isBackward = false;
	private readonly _attrs = new Map<string, unknown>();

	get rangeCount(): number {
		return this._ranges.length;
	}

	get anchor(): Position | null {
		if (this._ranges.length === 0) return null;
		const r = this._isBackward ? this._ranges[this._ranges.length - 1]! : this._ranges[0]!;
		return this._isBackward ? r.end : r.start;
	}

	get focus(): Position | null {
		const r = this._ranges[this._ranges.length - 1];
		if (!r) return null;
		return this._isBackward ? r.start : r.end;
	}

	get isCollapsed(): boolean {
		if (this._ranges.length === 0) return true;
		return this._ranges.length === 1 && this._ranges[0]!.isCollapsed;
	}

	get isBackward(): boolean {
		return this._isBackward;
	}

	getFirstRange(): Range | null {
		return this._ranges[0] ?? null;
	}

	getLastRange(): Range | null {
		return this._ranges[this._ranges.length - 1] ?? null;
	}

	getFirstPosition(): Position | null {
		const r = this.getFirstRange();
		return r ? r.start : null;
	}

	getLastPosition(): Position | null {
		const r = this.getLastRange();
		return r ? r.end : null;
	}

	*getRanges(): IterableIterator<Range> {
		for (const r of this._ranges) yield r;
	}

	containsEntireContent(element?: Element): boolean {
		const range = this._ranges[0];
		if (!range) return false;
		if (element) {
			return (
				range.start.isEqual(Position.fromParentAndOffset(element, 0)) &&
				range.end.isEqual(Position.fromParentAndOffset(element, element.maxOffset))
			);
		}
		return range.start.isAtStart && range.end.isAtEnd;
	}

	getSelectedElement(): Node | null {
		if (this._ranges.length !== 1) return null;
		const r = this._ranges[0]!;
		// Right after a paste/insert can rewrite the tree shorter, a live
		// DocumentSelection range may briefly point at a path that no longer
		// resolves. `nodeAfter` would then throw RangeError from
		// `offsetToIndex` and tear down the UI sync loop. Treat that as "no
		// selected element"; the model post-fixers will bring the selection
		// back into bounds on the next change cycle.
		let node: Node | null;
		try {
			node = r.start.nodeAfter;
		} catch {
			return null;
		}
		if (node) {
			let endNode: Position;
			try {
				endNode = r.start.getShiftedBy(node.offsetSize);
			} catch {
				return null;
			}
			if (r.end.isEqual(endNode)) return node;
		}
		return null;
	}

	setTo(target: SelectionSetTarget, options: SelectionPlaceOptions = {}): void {
		const ranges = normalizeRanges(target);
		assertValidSelectionRanges(ranges);
		// Validate: detect overlapping ranges.
		if (ranges.length > 1) {
			for (let i = 0; i < ranges.length; i++) {
				for (let j = i + 1; j < ranges.length; j++) {
					const intersection = ranges[i]!.getIntersection(ranges[j]!);
					if (intersection !== null && !intersection.isCollapsed) {
						throw new Error(
							'Selection.setTo: ranges must not overlap',
						);
					}
				}
			}
		}
		this._ranges = ranges;
		this._isBackward = options.backward ?? false;
		if (!this.isCollapsed) this._clearAttributes();
		this.fire('change:range');
	}

	setFocus(position: Position): void {
		if (this._ranges.length === 0) {
			this._ranges = [new Range(position)];
		} else {
			const last = this._ranges[this._ranges.length - 1]!;
			const anchor = this._isBackward ? last.end : last.start;
			if (position.isBefore(anchor)) {
				this._ranges[this._ranges.length - 1] = new Range(position, anchor);
				this._isBackward = true;
			} else {
				this._ranges[this._ranges.length - 1] = new Range(anchor, position);
				this._isBackward = false;
			}
		}
		this.fire('change:range');
	}

	getAttribute(key: string): unknown {
		return this._attrs.get(key);
	}

	hasAttribute(key: string): boolean {
		return this._attrs.has(key);
	}

	getAttributes(): IterableIterator<[string, unknown]> {
		return this._attrs.entries();
	}

	setAttribute(key: string, value: unknown): void {
		const prev = this._attrs.get(key);
		this._attrs.set(key, value);
		if (prev !== value) {
			this.fire(`change:attribute:${key}`, value, prev);
			this.fire('change:attribute', key, value, prev);
		}
	}

	removeAttribute(key: string): void {
		if (this._attrs.delete(key)) {
			this.fire(`change:attribute:${key}`, undefined, null);
			this.fire('change:attribute', key, undefined, null);
		}
	}

	private _clearAttributes(): void {
		if (this._attrs.size === 0) return;
		const keys = [...this._attrs.keys()];
		this._attrs.clear();
		for (const key of keys) {
			this.fire(`change:attribute:${key}`, undefined, null);
			this.fire('change:attribute', key, undefined, null);
		}
	}
}

function normalizeRanges(target: SelectionSetTarget): Range[] {
	if (target == null) return [];
	if (target instanceof Range) return [target];
	if (Array.isArray(target)) return target.slice();
	if (target instanceof Position) return [new Range(target)];
	if (target instanceof Selection) return [...target.getRanges()];
	if ('node' in target) {
		const parent = target.node.parent;
		if (!parent) throw new Error('Selection.setTo: node has no parent');
		const start = target.node.startOffset ?? 0;
		const offset = target.offset ?? 0;
		const startPos = Position.fromParentAndOffset(parent, start + offset);
		const endPos = Position.fromParentAndOffset(parent, start + offset);
		return [new Range(startPos, endPos)];
	}
	throw new Error('Selection.setTo: unsupported target');
}

function assertValidSelectionRanges(ranges: readonly Range[]): void {
	for (const range of ranges) {
		assertValidSelectionPosition(range.start);
		assertValidSelectionPosition(range.end);
	}
}

function assertValidSelectionPosition(position: Position): void {
	try {
		void position.parent;
		void position.offset;
	} catch (error) {
		if (error instanceof RangeError) {
			throw new RangeError('Selection.setTo: range position does not resolve in the current document');
		}
		throw error;
	}
}
