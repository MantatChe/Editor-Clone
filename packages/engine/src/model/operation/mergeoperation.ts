// SPDX-License-Identifier: MIT

import { Element } from '../element.js';
import { Position } from '../position.js';
import { Operation } from './operation.js';
import { positionToJSON } from './serialize.js';
import { SplitOperation } from './splitoperation.js';

export class MergeOperation extends Operation {
	readonly type = 'merge' as const;
	readonly isDocumentOperation = true;
	readonly sourcePosition: Position;
	readonly howMany: number;
	readonly targetPosition: Position;
	readonly deletionPosition: Position;
	readonly graveyardPosition: Position;

	constructor(
		baseVersion: number,
		sourcePosition: Position,
		howMany: number,
		targetPosition: Position,
		deletionPosition: Position,
		graveyardPosition: Position,
	) {
		super(baseVersion);
		this.sourcePosition = sourcePosition;
		this.howMany = howMany;
		this.targetPosition = targetPosition;
		this.deletionPosition = deletionPosition;
		this.graveyardPosition = graveyardPosition;
	}

	_execute(): void {
		const left = this.sourcePosition.nodeBefore;
		const right = this.sourcePosition.nodeAfter;
		if (!(left instanceof Element) || !(right instanceof Element)) {
			throw new Error('MergeOperation: both sides of the position must be elements');
		}
		if (left.name !== right.name) {
			throw new Error(
				`MergeOperation: cannot merge elements of different names ('${left.name}' vs '${right.name}')`,
			);
		}
		const moved = right._removeChildren(0, right.childCount);
		left._insertChild(left.childCount, moved);
		const rp = right.parent;
		if (rp) rp._removeChildren(rp.getChildIndex(right)!, 1);
		// Always append to graveyard end — stored offset may be stale after
		// serialization/undo cycles (same pattern as RemoveOperation).
		const graveParent = this.graveyardPosition.parent;
		graveParent._insertChild(graveParent.childCount, right);
	}

	getReversed(): Operation {
		return new SplitOperation(-1, this.targetPosition, this.howMany, this.sourcePosition, this.graveyardPosition);
	}

	override clone(): MergeOperation {
		return new MergeOperation(
			this.baseVersion,
			this.sourcePosition,
			this.howMany,
			this.targetPosition,
			this.deletionPosition,
			this.graveyardPosition,
		);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			sourcePosition: positionToJSON(this.sourcePosition),
			howMany: this.howMany,
			targetPosition: positionToJSON(this.targetPosition),
			deletionPosition: positionToJSON(this.deletionPosition),
			graveyardPosition: positionToJSON(this.graveyardPosition),
		};
	}
}
