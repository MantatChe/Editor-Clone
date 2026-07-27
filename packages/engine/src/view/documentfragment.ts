// SPDX-License-Identifier: MIT

import ViewNode, { type ViewNodeParent } from './node.js';

/**
 * A lightweight container for a detached subtree of view nodes. Used as an
 * intermediate representation during upcast and downcast operations.
 *
 * Does NOT have a parent or DOM binding — it is a pure tree-structure holder.
 */
export class ViewDocumentFragment {
	private readonly _children: ViewNode[] = [];

	get childCount(): number {
		return this._children.length;
	}

	get maxOffset(): number {
		let total = 0;
		for (const child of this._children) total += viewChildOffsetSize(child);
		return total;
	}

	getChild(index: number): ViewNode | undefined {
		return this._children[index];
	}

	getChildIndex(node: ViewNode): number | null {
		const idx = this._children.indexOf(node);
		return idx === -1 ? null : idx;
	}

	getChildren(): IterableIterator<ViewNode> {
		return this._children[Symbol.iterator]();
	}

	/** @internal */
	_insertChild(index: number, items: ViewNode | Iterable<ViewNode>): void {
		const list = Array.isArray(items) ? items : [items];
		for (const item of list) {
			if (item.parent) {
				throw new Error('ViewDocumentFragment._insertChild: node already has a parent');
			}
			item._setParent(this as unknown as ViewNodeParent);
		}
		this._children.splice(index, 0, ...list);
	}

	/** @internal */
	_removeChildren(index: number, howMany = 1): ViewNode[] {
		const removed = this._children.splice(index, howMany);
		for (const item of removed) item._setParent(null);
		return removed;
	}

	/** @internal */
	_appendChild(child: ViewNode): void {
		this._insertChild(this._children.length, child);
	}
}

function viewChildOffsetSize(child: ViewNode): number {
	const maybeElement = child as ViewNode & { readonly maxOffset?: number };
	if (typeof maybeElement.maxOffset === 'number') {
		return maybeElement.maxOffset;
	}
	return child.offsetSize;
}
