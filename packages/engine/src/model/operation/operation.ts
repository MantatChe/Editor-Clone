// SPDX-License-Identifier: MIT

import type { SerializedOperation } from './serialize.js';
import { OPERATION_SERIALIZATION_VERSION } from './serialization.js';

export type OpType =
	| 'insert'
	| 'remove'
	| 'reinsert'
	| 'move'
	| 'attribute'
	| 'rename'
	| 'split'
	| 'merge'
	| 'marker'
	| 'rootAttribute'
	| 'noop'
	| 'detach';

/**
 * Abstract base for every Operation in the engine.
 *
 * Operations are pure data bundles with an `_execute()` method that applies the
 * operation to a document. They are produced by the Writer during
 * `Document.change()` callbacks and are the unit of undo, redo, and OT.
 */
export abstract class Operation {
	readonly baseVersion: number;
	abstract readonly type: OpType;
	abstract readonly isDocumentOperation: boolean;

	constructor(baseVersion: number) {
		this.baseVersion = baseVersion;
	}

	abstract _execute(): void;
	abstract getReversed(): Operation;
	abstract clone(): Operation;

	toJSON(): SerializedOperation {
		const base: Record<string, unknown> = {
			__type: this.type,
			schemaVersion: OPERATION_SERIALIZATION_VERSION,
			baseVersion: this.baseVersion,
		};
		const extra = this._extraJSON();
		if (extra) Object.assign(base, extra);
		return base as unknown as SerializedOperation;
	}

	protected _extraJSON(): Record<string, unknown> | null {
		return null;
	}
}
