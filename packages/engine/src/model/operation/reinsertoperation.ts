// SPDX-License-Identifier: MIT

import { MoveOperation } from './moveoperation.js';
import type { OpType } from './operation.js';
import type { Position } from '../position.js';

export class ReinsertOperation extends MoveOperation {
	override readonly type: OpType = 'reinsert';

	constructor(baseVersion: number, sourcePosition: Position, howMany: number, targetPosition: Position) {
		super(baseVersion, sourcePosition, howMany, targetPosition);
	}

	override clone(): ReinsertOperation {
		return new ReinsertOperation(this.baseVersion, this.sourcePosition, this.howMany, this.targetPosition);
	}
}
