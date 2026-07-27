// SPDX-License-Identifier: MIT

import ViewElement from './element.js';
import ViewText from './text.js';
import type ViewNode from './node.js';
import type { ViewDocumentFragment } from './documentfragment.js';

/**
 * Item emitted by the {@link TreeWalker} for each visited node.
 */
export interface TreeWalkerValue {
	item: ViewNode;
	length: number;
	previousPosition: number;
	nextPosition: number;
	parent: ViewElement | ViewDocumentFragment;
	type: 'elementStart' | 'elementEnd' | 'text';
}

/**
 * Depth-first walker over a view tree. Yields one value per node:
 * - `elementStart` when entering an element
 * - `text` for each text node
 * - `elementEnd` when leaving an element
 */
export default class TreeWalker {
	private _items: TreeWalkerValue[] | null = null;

	constructor(iterator: Iterable<ViewNode>) {
		this._items = this._flatten(iterator);
	}

	*[Symbol.iterator](): IterableIterator<TreeWalkerValue> {
		if (this._items) {
			for (const item of this._items) {
				yield item;
			}
		}
	}

	private _flatten(nodes: Iterable<ViewNode>): TreeWalkerValue[] {
		const result: TreeWalkerValue[] = [];
		let previousPosition = 0;

		for (const node of nodes) {
			const parent = node.parent ?? ({} as ViewElement);
			const length = node.offsetSize;
			const startItem: TreeWalkerValue = {
				item: node,
				length,
				previousPosition,
				nextPosition: previousPosition + length,
				parent,
				type: 'elementStart',
			};

			if (node instanceof ViewText) {
				startItem.type = 'text';
				result.push(startItem);
			} else if (node instanceof ViewElement) {
				result.push(startItem);
				const children = node as { getChildren?: () => IterableIterator<ViewNode> };
				if (typeof children.getChildren === 'function') {
					const childItems = this._flatten(children.getChildren());
					for (const ci of childItems) {
						result.push(ci);
					}
				}
				const endItem: TreeWalkerValue = {
					item: node,
					length,
					previousPosition: startItem.nextPosition,
					nextPosition: startItem.nextPosition,
					parent,
					type: 'elementEnd',
				};
				result.push(endItem);
			}

			previousPosition += length;
		}

		return result;
	}
}
