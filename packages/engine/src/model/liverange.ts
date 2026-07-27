// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import { Position } from './position.js';
import { Range } from './range.js';

/**
 * A {@link Range} that lives across document mutations.
 *
 * In P0-S03 it only holds positions and exposes `detach()` for cleanup. The
 * Operation-driven transformation wiring lands in P0-S04 once Operations exist;
 * the `change:range` and `change:content` events are reserved for that wiring.
 */
export class LiveRange extends Range {
	readonly events = new Emitter();
	private _detached = false;

	constructor(start: Position, end?: Position) {
		super(start, end);
	}

	get isDetached(): boolean {
		return this._detached;
	}

	detach(): void {
		this._detached = true;
		this.events.stopListening();
	}
}
