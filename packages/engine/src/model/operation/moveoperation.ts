// SPDX-License-Identifier: MIT

import { Position } from '../position.js';
import { Operation, type OpType } from './operation.js';
import { positionToJSON } from './serialize.js';

export class MoveOperation extends Operation {
	readonly type: OpType = 'move';
	readonly isDocumentOperation = true;
	readonly sourcePosition: Position;
	readonly howMany: number;
	readonly targetPosition: Position;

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
		const actualHowMany = moved.reduce((s, n) => s + n.offsetSize, 0);

		let dstOffset = Math.min(this.targetPosition.offset, this.targetPosition.parent.maxOffset);
		if (this.sourcePosition.parent === this.targetPosition.parent) {
			if (this.targetPosition.offset >= this.sourcePosition.offset + this.howMany) {
				dstOffset = Math.max(0, this.targetPosition.offset - actualHowMany);
			} else if (this.targetPosition.offset > this.sourcePosition.offset) {
				throw new Error('MoveOperation: targetPosition is inside the source range');
			}
		}
		const dstParent = this.targetPosition.parent;
		const dstIdx = dstParent.offsetToIndex(dstOffset);
		dstParent._insertChild(dstIdx, moved);
	}

	getReversed(): Operation {
		let newSrc = this.targetPosition;
		if (
			this.sourcePosition.parent === this.targetPosition.parent &&
			this.targetPosition.offset >= this.sourcePosition.offset + this.howMany
		) {
			newSrc = newSrc.getShiftedBy(-this.howMany);
		}
		return new MoveOperation(-1, newSrc, this.howMany, this.sourcePosition);
	}

	override clone(): MoveOperation {
		return new MoveOperation(this.baseVersion, this.sourcePosition, this.howMany, this.targetPosition);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			sourcePosition: positionToJSON(this.sourcePosition),
			howMany: this.howMany,
			targetPosition: positionToJSON(this.targetPosition),
		};
	}
}
