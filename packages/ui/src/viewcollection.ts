// SPDX-License-Identifier: MIT

import type View from './view.js';

export type ViewCollectionChangeType = 'add' | 'remove' | 'clear';
export type ViewCollectionChangeCallback = (type: ViewCollectionChangeType, items: readonly View[]) => void;

/**
 * Ordered collection of {@link View} instances used by composite widgets
 * such as {@link ToolbarView}.
 */
export default class ViewCollection implements Iterable<View> {
	private readonly _items: View[] = [];
	private readonly _membership = new Set<View>();

	constructor(private readonly _onChange?: ViewCollectionChangeCallback) {}

	get length(): number {
		return this._items.length;
	}

	add(...items: View[]): void {
		const added: View[] = [];
		for (const item of items) {
			if (this._membership.has(item)) continue;
			this._membership.add(item);
			this._items.push(item);
			added.push(item);
		}
		if (added.length > 0) this._onChange?.('add', added);
	}

	remove(item: View): void {
		if (!this._membership.delete(item)) return;
		const index = this._items.indexOf(item);
		if (index >= 0) this._items.splice(index, 1);
		this._onChange?.('remove', [item]);
	}

	clear(): void {
		const removed = this._items.slice();
		this._items.length = 0;
		this._membership.clear();
		if (removed.length > 0) this._onChange?.('clear', removed);
	}

	get(index: number): View | undefined {
		return this._items[index];
	}

	map<T>(callback: (view: View, index: number) => T): T[] {
		return this._items.map(callback);
	}

	forEach(callback: (view: View, index: number) => void): void {
		this._items.forEach(callback);
	}

	[Symbol.iterator](): Iterator<View> {
		return this._items[Symbol.iterator]();
	}
}
