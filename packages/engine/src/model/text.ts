// SPDX-License-Identifier: MIT

import { Node } from './node.js';

/**
 * Immutable text leaf node.
 *
 * Splitting or merging Text nodes is performed by Operations (which create new
 * Text instances) — `data` itself is never mutated post-construction.
 */
export class Text extends Node {
	readonly data: string;

	constructor(data: string, attributes?: Record<string, unknown> | Iterable<[string, unknown]>) {
		super();
		this.data = data;
		if (attributes) {
			this._copyAttributesFrom(
				attributes instanceof Map || Symbol.iterator in (attributes as object)
					? (attributes as Iterable<[string, unknown]>)
					: Object.entries(attributes as Record<string, unknown>),
			);
		}
	}

	override get offsetSize(): number {
		return this.data.length;
	}

	/** @internal */
	_clone(): Text {
		return new Text(this.data, this.getAttributes());
	}

	override toJSON(): unknown {
		const base = super.toJSON() as Record<string, unknown>;
		return { ...base, data: this.data };
	}
}
