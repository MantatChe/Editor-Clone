// SPDX-License-Identifier: MIT

import type { Node } from '../model/node.js';
import { ConsumableStore, type ConsumableType } from './consumabletypes.js';

/**
 * Per-batch ledger tracking which model node tokens have been consumed by
 * downcast converters. Created fresh inside each
 * {@link createDowncastApi} call so two `change:data` batches never share
 * consumable state on the same model node identity.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export default class ModelConsumable {
	private readonly _store = new ConsumableStore();

	/**
	 * @returns `true` if the token is still available to consume.
	 */
	test(item: Node, type: ConsumableType): boolean {
		return this._store.test(item, type);
	}

	/**
	 * Atomic test-and-set: returns `true` only on first claim per token per
	 * (item, this) pair.
	 */
	consume(item: Node, type: ConsumableType): boolean {
		return this._store.consume(item, type);
	}

	/**
	 * Restores a previously consumed token (e.g. a converter chose to abort
	 * after claiming).
	 */
	revert(item: Node, type: ConsumableType): void {
		this._store.revert(item, type);
	}

	/**
	 * Inspection hook: no-op. Tokens are claimed lazily via `consume()` so
	 * pre-seeding attribute keys would be dead work on the downcast hot
	 * path (see audit perf M4 / arch M10).
	 */
	registerModelNode(node: Node): void {
		void node;
	}

	/**
	 * Reset the ledger for the next `change:data` batch while reusing this
	 * instance (audit perf M8).
	 */
	reset(): void {
		this._store.clear();
	}
}
