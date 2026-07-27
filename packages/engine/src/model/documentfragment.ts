// SPDX-License-Identifier: MIT

import { Node } from './node.js';
import { Text } from './text.js';
import { Element } from './element.js';
import type { Range } from './range.js';

export class DocumentFragment {
	readonly parent: null = null;
	readonly document: null = null;
	readonly markers = new Map<string, Range>();
	private readonly _children: Node[] = [];

	constructor(children?: Iterable<Node>) {
		if (children) this._insertChild(0, children);
	}

	get root(): DocumentFragment {
		return this;
	}

	get childCount(): number {
		return this._children.length;
	}

	get maxOffset(): number {
		let total = 0;
		for (const child of this._children) total += child.offsetSize;
		return total;
	}

	get isEmpty(): boolean {
		return this._children.length === 0;
	}

	getChild(index: number): Node | undefined {
		return this._children[index];
	}

	getChildIndex(node: Node): number | null {
		const idx = this._children.indexOf(node);
		return idx === -1 ? null : idx;
	}

	getChildStartOffset(node: Node): number | null {
		const idx = this.getChildIndex(node);
		if (idx === null) return null;
		let off = 0;
		for (let i = 0; i < idx; i++) off += this._children[i]!.offsetSize;
		return off;
	}

	getChildAtOffset(offset: number): Node | undefined {
		if (offset < 0) return undefined;
		let acc = 0;
		for (const child of this._children) {
			const next = acc + child.offsetSize;
			if (offset < next) return child;
			acc = next;
		}
		return undefined;
	}

	offsetToIndex(offset: number): number {
		if (offset === 0) return 0;
		let acc = 0;
		for (let i = 0; i < this._children.length; i++) {
			acc += this._children[i]!.offsetSize;
			if (offset === acc) return i + 1;
			if (offset < acc) return i;
		}
		if (offset === acc) return this._children.length;
		throw new RangeError(`offsetToIndex: offset ${offset} exceeds fragment content (max=${acc})`);
	}

	getChildren(): IterableIterator<Node> {
		return this._children[Symbol.iterator]();
	}

	isAttached(): boolean {
		return false;
	}

	toJSON(): unknown {
		return {
			name: '$documentFragment',
			children: this._children.map(c => c.toJSON()),
		};
	}

	// --- internal mutation API ---

	/** @internal */
	_insertChild(index: number, items: Node | Iterable<Node>): void {
		const list = items instanceof Node ? [items] : [...items];
		for (const item of list) {
			if (item.parent) {
				throw new Error('DocumentFragment._insertChild: node already has a parent');
			}
			item._setParent(this);
		}
		insertMany(this._children, index, list);
	}

	/** @internal */
	_removeChildren(index: number, howMany = 1): Node[] {
		const removed = this._children.splice(index, howMany);
		for (const item of removed) item._setParent(null);
		return removed;
	}
}

function insertMany(target: Node[], index: number, list: Node[]): void {
	const chunkSize = 32768;
	if (list.length <= chunkSize) {
		target.splice(index, 0, ...list);
		return;
	}
	for (let offset = 0; offset < list.length; offset += chunkSize) {
		target.splice(index + offset, 0, ...list.slice(offset, offset + chunkSize));
	}
}

export { Element, Text };
