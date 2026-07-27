// SPDX-License-Identifier: MIT

import type { DocumentFragment } from './documentfragment.js';
import { Element } from './element.js';
import { Node } from './node.js';
import { Position } from './position.js';
import { Text } from './text.js';
import { TextProxy } from './textproxy.js';

export type RangeWalkerItem =
	| { type: 'elementStart'; item: Element; previousPosition: Position; nextPosition: Position; length: 1 }
	| { type: 'elementEnd'; item: Element; previousPosition: Position; nextPosition: Position; length: 1 }
	| { type: 'text'; item: TextProxy; previousPosition: Position; nextPosition: Position; length: number };

export class Range {
	readonly start: Position;
	readonly end: Position;

	constructor(start: Position, end?: Position) {
		this.start = start;
		this.end = end ?? start;
		if (this.start.root !== this.end.root) {
			throw new Error('Range: start and end must share the same root');
		}
		if (this.start.isAfter(this.end)) {
			throw new Error('Range: start must not be after end');
		}
	}

	get isCollapsed(): boolean {
		return this.start.isEqual(this.end);
	}

	get isFlat(): boolean {
		return this.start.path.length === this.end.path.length && pathsEqualExceptLast(this.start.path, this.end.path);
	}

	get root(): Position['root'] {
		return this.start.root;
	}

	containsPosition(position: Position): boolean {
		if (position.root !== this.root) return false;
		return position.isAfter(this.start) && position.isBefore(this.end);
	}

	containsRange(other: Range, loose = false): boolean {
		if (other.root !== this.root) return false;
		const startOk = other.start.isAfter(this.start) || other.start.isEqual(this.start);
		const endOk = other.end.isBefore(this.end) || other.end.isEqual(this.end);
		return startOk && endOk;
	}

	getIntersection(other: Range): Range | null {
		if (other.root !== this.root) return null;
		const start = this.start.isAfter(other.start) ? this.start : other.start;
		const end = this.end.isBefore(other.end) ? this.end : other.end;
		if (start.isAfter(end)) return null;
		return new Range(start, end);
	}

	isEqual(other: Range): boolean {
		return this.start.isEqual(other.start) && this.end.isEqual(other.end);
	}

	getMinimalFlatRanges(): Range[] {
		if (this.isCollapsed) return [];
		if (this.isFlat) return [this];

		// Walk from start to end via the common ancestor in three phases:
		//   (1) ascend from start until cursor's container matches the common-ancestor depth,
		//   (2) emit a flat "between branches" hop at common-ancestor depth (may be empty),
		//   (3) descend toward end, emitting a flat range at each level.
		const sp = this.start.path;
		const ep = this.end.path;
		const minLen = Math.min(sp.length, ep.length);
		let commonDepth = 0;
		while (commonDepth < minLen - 1 && sp[commonDepth] === ep[commonDepth]) commonDepth++;

		const out: Range[] = [];
		const pushIfNonEmpty = (a: Position, b: Position): void => {
			if (a.isBefore(b)) out.push(new Range(a, b));
		};

		// Phase 1 — ascend
		let cursor = this.start;
		while (cursor.path.length > commonDepth + 1) {
			const parentMax = cursor.parent.maxOffset;
			const flatEnd = new Position(this.root, [...cursor.path.slice(0, -1), parentMax]);
			pushIfNonEmpty(cursor, flatEnd);
			const ancestorPath = cursor.path.slice(0, -1);
			ancestorPath[ancestorPath.length - 1] = ancestorPath[ancestorPath.length - 1]! + 1;
			cursor = new Position(this.root, ancestorPath);
		}

		// Phase 2 — pivot at the common-ancestor depth
		if (sp[commonDepth] !== ep[commonDepth]) {
			const pivot = new Position(this.root, [...cursor.path.slice(0, -1), ep[commonDepth]!]);
			pushIfNonEmpty(cursor, pivot);
			cursor = pivot;
		}

		// Phase 3 — descend
		while (cursor.path.length < ep.length) {
			cursor = new Position(this.root, [...cursor.path, 0]);
			if (cursor.path.length === ep.length) {
				pushIfNonEmpty(cursor, this.end);
				return out;
			}
			const branchEnd = new Position(this.root, [...cursor.path.slice(0, -1), ep[cursor.path.length - 1]!]);
			pushIfNonEmpty(cursor, branchEnd);
			cursor = branchEnd;
		}
		return out;
	}

	*getWalker(options?: { singleCharacters?: boolean }): IterableIterator<RangeWalkerItem> {
		const single = options?.singleCharacters ?? false;
		const visited = new WeakSet<Element>();
		const range = this;

		function* walkParent(
			parent: Element | DocumentFragment,
			startOffset: number,
			endOffset: number,
		): IterableIterator<RangeWalkerItem> {
			let offset = startOffset;
			while (offset < endOffset) {
				const child = parent.getChildAtOffset(offset);
				if (!child) break;
				const childStart = child.startOffset ?? offset;
				const childEnd = childStart + child.offsetSize;
				if (child instanceof Text) {
					const sliceStart = Math.max(offset, childStart) - childStart;
					const sliceEnd = Math.min(endOffset, childEnd) - childStart;
					const length = sliceEnd - sliceStart;
					if (length > 0) {
						if (single) {
							for (let i = 0; i < length; i++) {
								const prev = Position.fromParentAndOffset(parent, offset + i);
								const next = Position.fromParentAndOffset(parent, offset + i + 1);
								yield {
									type: 'text',
									item: new TextProxy(child, sliceStart + i, 1),
									previousPosition: prev,
									nextPosition: next,
									length: 1,
								};
							}
						} else {
							const prev = Position.fromParentAndOffset(parent, offset);
							const next = Position.fromParentAndOffset(parent, offset + length);
							yield {
								type: 'text',
								item: new TextProxy(child, sliceStart, length),
								previousPosition: prev,
								nextPosition: next,
								length,
							};
						}
					}
					offset = childEnd;
				} else if (child instanceof Element) {
					if (!visited.has(child)) {
						visited.add(child);
						const prev = Position.fromParentAndOffset(parent, offset);
						const next = Position.fromParentAndOffset(parent, offset + 1);
						yield {
							type: 'elementStart',
							item: child,
							previousPosition: prev,
							nextPosition: next,
							length: 1,
						};
					}
					yield* walkParent(child, 0, child.maxOffset);
					const afterPrev = Position.fromParentAndOffset(parent, offset);
					const afterNext = Position.fromParentAndOffset(parent, offset + 1);
					yield {
						type: 'elementEnd',
						item: child,
						previousPosition: afterPrev,
						nextPosition: afterNext,
						length: 1,
					};
					offset = childEnd;
				} else {
					offset += 1;
				}
			}
		}

		const startPath = range.start.path;
		const endPath = range.end.path;
		if (sameContainer(startPath, endPath)) {
			yield* walkParent(range.start.parent, range.start.offset, range.end.offset);
		} else {
			// Walk minimal flat ranges sequentially to maintain ordering.
			for (const flat of range.getMinimalFlatRanges()) {
				yield* walkParent(flat.start.parent, flat.start.offset, flat.end.offset);
			}
		}
	}

	static createIn(element: Element | DocumentFragment): Range {
		const start = Position.fromParentAndOffset(element, 0);
		const end = Position.fromParentAndOffset(element, element.maxOffset);
		return new Range(start, end);
	}

	static createOn(item: Node): Range {
		const parent = item.parent;
		if (!parent) throw new Error('Range.createOn: node is detached');
		const start = item.startOffset ?? 0;
		const startPos = Position.fromParentAndOffset(parent, start);
		const endPos = Position.fromParentAndOffset(parent, start + item.offsetSize);
		return new Range(startPos, endPos);
	}

	static createFromPositionAndShift(position: Position, shift: number): Range {
		const end = position.getShiftedBy(shift);
		return shift < 0 ? new Range(end, position) : new Range(position, end);
	}
}

function pathsEqualExceptLast(a: readonly number[], b: readonly number[]): boolean {
	for (let i = 0; i < a.length - 1; i++) {
		if (a[i] !== b[i]) return false;
	}
	return true;
}

function sameContainer(a: readonly number[], b: readonly number[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length - 1; i++) {
		if (a[i] !== b[i]) return false;
	}
	return true;
}
