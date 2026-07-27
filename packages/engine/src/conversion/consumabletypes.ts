// SPDX-License-Identifier: MIT

/**
 * Consumable token kinds used by upcast/downcast converters.
 *
 * Tokens label individual sources of conversion responsibility on a node
 * (its name, an attribute, a CSS style property, a CSS class). A converter
 * that consumes a token claims exclusive responsibility for materializing
 * that piece of information in the opposite tree.
 *
 * Consumable storage is owned by the consumable INSTANCE (not module-global)
 * so each conversion pass starts with a fresh ledger.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#attributes-2
 * @see https://dom.spec.whatwg.org/#concept-tree
 */
export type ConsumableType = 'name' | `attribute:${string}` | `styles:${string}` | `classes:${string}`;

/**
 * Per-instance backing store used by {@link ModelConsumable} and
 * {@link ElementConsumable}. Two consumable instances share zero state.
 *
 * @internal
 */
export class ConsumableStore {
	private _store = new WeakMap<object, Set<ConsumableType>>();

	/**
	 * Returns `true` while no prior `consume()` has claimed this token on
	 * this instance.
	 */
	test(item: object, type: ConsumableType): boolean {
		const set = this._store.get(item);
		if (!set) return true;
		return !set.has(type);
	}

	/**
	 * Atomic test-and-set. Returns `true` exactly once per token per item
	 * for the lifetime of this store; subsequent calls return `false`.
	 */
	consume(item: object, type: ConsumableType): boolean {
		let set = this._store.get(item);
		if (!set) {
			set = new Set();
			this._store.set(item, set);
		}
		if (set.has(type)) return false;
		set.add(type);
		return true;
	}

	/**
	 * Restores consumability of a token previously claimed via `consume()`.
	 */
	revert(item: object, type: ConsumableType): void {
		this._store.get(item)?.delete(type);
	}

	/**
	 * Drop all per-item ledgers so this store can serve another conversion
	 * batch without allocating a new {@link ModelConsumable} shell (audit
	 * perf M8).
	 */
	clear(): void {
		this._store = new WeakMap();
	}
}
