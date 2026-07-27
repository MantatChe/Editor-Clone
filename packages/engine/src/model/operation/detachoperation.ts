// SPDX-License-Identifier: MIT

import { Position } from '../position.js';
import { Operation } from './operation.js';
import { positionToJSON } from './serialize.js';
import type { SerializedOperation } from './serialize.js';

export class DetachOperation extends Operation {
	readonly type = 'detach' as const;
	readonly isDocumentOperation = false;
	readonly sourcePosition: Position;
	readonly howMany: number;

	constructor(baseVersion: number, sourcePosition: Position, howMany: number) {
		super(baseVersion);
		this.sourcePosition = sourcePosition;
		this.howMany = howMany;
	}

	_execute(): void {
		const parent = this.sourcePosition.parent;
		const parentMax = parent.maxOffset;
		const srcOff = Math.min(this.sourcePosition.offset, parentMax);
		const howMany = Math.min(this.howMany, parentMax - srcOff);
		if (howMany === 0) return;
		const startIdx = parent.offsetToIndex(srcOff);
		const endIdx = parent.offsetToIndex(srcOff + howMany);
		parent._removeChildren(startIdx, endIdx - startIdx);
		// Nodes are NOT sent to graveyard — they are permanently detached.
	}

	getReversed(): Operation {
		throw new Error('DetachOperation.getReversed: detach is irreversible');
	}

	override clone(): DetachOperation {
		return new DetachOperation(this.baseVersion, this.sourcePosition, this.howMany);
	}

	override toJSON(): SerializedOperation {
		throw new Error('DetachOperation.toJSON: detach is not serializable');
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			sourcePosition: positionToJSON(this.sourcePosition),
			howMany: this.howMany,
		};
	}
}
