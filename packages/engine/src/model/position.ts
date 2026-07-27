// SPDX-License-Identifier: MIT

import { Element } from './element.js';
import type { DocumentFragment } from './documentfragment.js';
import type { Node } from './node.js';
import { Text } from './text.js';
import type { RootElement } from './rootelement.js';

export type PositionStickiness = 'toNone' | 'toNext' | 'toPrevious';
export type PositionRoot = RootElement | DocumentFragment;

export type PositionRelation = 'same' | 'before' | 'after' | 'different';

function isPathValid(path: readonly number[]): boolean {
	if (path.length === 0) return false;
	for (const seg of path) {
		if (!Number.isInteger(seg) || seg < 0) return false;
	}
	return true;
}

/**
 * Resolves a path within a root to its containing parent (Element|DocumentFragment) +
 * the local offset within that parent.
 */
function resolve(
	root: PositionRoot,
	path: readonly number[],
): {
	parent: Element | DocumentFragment;
	offset: number;
} {
	let parent: Element | DocumentFragment = root;
	for (let depth = 0; depth < path.length - 1; depth++) {
		const offsetSegment = path[depth]!;
		if (!(parent instanceof Element) && depth > 0) {
			throw new RangeError('Position.resolve: descending into a non-Element parent');
		}
		const childIndex = parent.offsetToIndex(offsetSegment);
		const child = parent.getChild(childIndex);
		if (child instanceof Text) {
			// Path segment lands inside a text node — that's only valid at the leaf.
			throw new RangeError('Position.resolve: path descends into a Text node');
		}
		if (!(child instanceof Element)) {
			throw new RangeError('Position.resolve: path descends into a non-Element');
		}
		parent = child;
	}
	return { parent, offset: path[path.length - 1]! };
}

export class Position {
	readonly root: PositionRoot;
	readonly path: readonly number[];
	readonly stickiness: PositionStickiness;

	constructor(root: PositionRoot, path: readonly number[], stickiness: PositionStickiness = 'toNone') {
		if (!isPathValid(path)) {
			throw new RangeError(
				`Position: path must be non-empty array of non-negative integers, got ${JSON.stringify(path)}`,
			);
		}
		this.root = root;
		this.path = Object.freeze([...path]);
		this.stickiness = stickiness;
	}

	static fromParentAndOffset(
		parent: Element | DocumentFragment,
		offset: number,
		stickiness: PositionStickiness = 'toNone',
	): Position {
		const path: number[] = [offset];
		let walker: Element | DocumentFragment = parent;
		while (walker.parent) {
			const startOff = (walker as Element).startOffset ?? 0;
			path.unshift(startOff);
			walker = walker.parent;
		}
		return new Position(walker as PositionRoot, path, stickiness);
	}

	get parent(): Element | DocumentFragment {
		return resolve(this.root, this.path).parent;
	}

	get offset(): number {
		return resolve(this.root, this.path).offset;
	}

	get index(): number | null {
		const { parent, offset } = resolve(this.root, this.path);
		const idx = parent.offsetToIndex(offset);
		return idx;
	}

	get nodeBefore(): Node | null {
		const { parent, offset } = resolve(this.root, this.path);
		if (offset === 0) return null;
		const child = parent.getChildAtOffset(offset - 1);
		if (!child) return null;
		// A position interior to a Text has no node-before; ReferenceEditor semantics.
		const childEnd = (child.startOffset ?? 0) + child.offsetSize;
		return offset === childEnd ? child : null;
	}

	get nodeAfter(): Node | null {
		const { parent, offset } = resolve(this.root, this.path);
		const child = parent.getChildAtOffset(offset);
		if (!child) return null;
		// A position interior to a Text has no node-after; ReferenceEditor semantics.
		const childStart = child.startOffset ?? 0;
		return offset === childStart ? child : null;
	}

	get textNode(): Text | null {
		const { parent, offset } = resolve(this.root, this.path);
		if (offset === 0) return null;
		const child = parent.getChildAtOffset(offset);
		if (child instanceof Text) {
			const start = child.startOffset ?? 0;
			if (offset > start && offset < start + child.offsetSize) return child;
		}
		return null;
	}

	get isAtStart(): boolean {
		return this.path.every(seg => seg === 0);
	}

	get isAtEnd(): boolean {
		const { parent, offset } = resolve(this.root, this.path);
		return offset === parent.maxOffset;
	}

	isEqual(other: Position): boolean {
		return this.root === other.root && pathsEqual(this.path, other.path);
	}

	isBefore(other: Position): boolean {
		return this.compareWith(other) === 'before';
	}

	isAfter(other: Position): boolean {
		return this.compareWith(other) === 'after';
	}

	isTouching(other: Position): boolean {
		return this.compareWith(other) === 'same';
	}

	compareWith(other: Position): PositionRelation {
		if (this.root !== other.root) return 'different';
		const a = this.path;
		const b = other.path;
		const len = Math.min(a.length, b.length);
		for (let i = 0; i < len; i++) {
			if (a[i]! < b[i]!) return 'before';
			if (a[i]! > b[i]!) return 'after';
		}
		if (a.length === b.length) return 'same';
		return a.length < b.length ? 'before' : 'after';
	}

	getShiftedBy(shift: number): Position {
		const newPath = [...this.path];
		const last = newPath.length - 1;
		newPath[last] = Math.max(0, newPath[last]! + shift);
		return new Position(this.root, newPath, this.stickiness);
	}
}

function pathsEqual(a: readonly number[], b: readonly number[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return false;
	}
	return true;
}
