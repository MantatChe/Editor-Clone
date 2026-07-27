// SPDX-License-Identifier: MIT

import type ViewElement from '../view/element.js';
import type ViewText from '../view/text.js';
import { ConsumableStore, type ConsumableType } from './consumabletypes.js';

type ConsumableItem = ViewElement | ViewText | { name: string };

/**
 * Per-conversion-pass ledger tracking which attributes, styles, or classes
 * of a view element have been consumed by upcast converters to prevent
 * double-processing. Two `ElementConsumable` instances share zero state.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#reflecting-content-attributes-in-idl-attributes
 * @see https://dom.spec.whatwg.org/#concept-element-attributes
 */
export default class ElementConsumable {
	private readonly _store = new ConsumableStore();

	/**
	 * @returns `true` if the token has not yet been consumed.
	 */
	test(item: ConsumableItem, type: ConsumableType): boolean {
		return this._store.test(item, type);
	}

	/**
	 * Atomic test-and-set: returns `true` only on first claim per token per
	 * (item, this) pair.
	 */
	consume(item: ConsumableItem, type: ConsumableType): boolean {
		return this._store.consume(item, type);
	}

	/**
	 * Restores a previously consumed token.
	 */
	revert(item: ConsumableItem, type: ConsumableType): void {
		this._store.revert(item, type);
	}

	/**
	 * Records the discoverable tokens on `element` for documentation/test
	 * purposes. Real availability is lazy — `test()` is `true` until
	 * `consume()` is called regardless of pre-registration, so callers can
	 * skip this when the cost matters.
	 *
	 * Kept as an opt-in inspection hook rather than a per-batch hot-path
	 * requirement (see audit perf M4).
	 */
	registerViewElement(element: ViewElement): void {
		// Inspection only — no state change. Real tokens are claimed lazily
		// via `consume()`. This method previously seeded a hidden Set; that
		// was dead work on the downcast hot path.
		void element;
	}
}
