// SPDX-License-Identifier: MIT

import { Position } from '../position.js';
import { Operation } from './operation.js';
import { positionToJSON } from './serialize.js';
import { ReinsertOperation } from './reinsertoperation.js';

export class RemoveOperation extends Operation {
	readonly type = 'remove' as const;
	readonly isDocumentOperation = true;
	readonly sourcePosition: Position;
	readonly howMany: number;
	readonly targetPosition: Position;
	private _executedTargetPosition: Position | null = null;

	constructor(baseVersion: number, sourcePosition: Position, howMany: number, targetPosition: Position) {
		super(baseVersion);
		this.sourcePosition = sourcePosition;
		this.howMany = howMany;
		this.targetPosition = targetPosition;
	}

	_execute(): void {
		const srcParent = this.sourcePosition.parent;
		const srcParentMax = srcParent.maxOffset;
		const srcOff = Math.min(this.sourcePosition.offset, srcParentMax);
		const howMany = Math.min(this.howMany, srcParentMax - srcOff);
		if (howMany === 0) return;
		const srcIdx = srcParent.offsetToIndex(srcOff);
		const endIdx = srcParent.offsetToIndex(srcOff + howMany);
		const moved = srcParent._removeChildren(srcIdx, endIdx - srcIdx);
		if (moved.length === 0) return;
		// Always append to graveyard end so serialized/deserialized ops
		// never carry a stale targetPosition.offset across undo cycles.
		const graveParent = this.targetPosition.parent;
		this._executedTargetPosition = Position.fromParentAndOffset(graveParent, graveParent.maxOffset);
		graveParent._insertChild(graveParent.childCount, moved);
	}

	getReversed(): Operation {
		return new ReinsertOperation(
			-1,
			this._executedTargetPosition ?? this.targetPosition,
			this.howMany,
			this.sourcePosition,
		);
	}

	override clone(): RemoveOperation {
		return new RemoveOperation(this.baseVersion, this.sourcePosition, this.howMany, this.targetPosition);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			sourcePosition: positionToJSON(this.sourcePosition),
			howMany: this.howMany,
			targetPosition: positionToJSON(this.targetPosition),
		};
	}
}
