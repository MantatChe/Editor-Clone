// SPDX-License-Identifier: MIT

import { Operation } from './operation.js';

export class NoOperation extends Operation {
	readonly type = 'noop' as const;
	readonly isDocumentOperation = false;

	constructor(baseVersion: number) {
		super(baseVersion);
	}

	_execute(): void {
		// intentionally empty
	}

	getReversed(): Operation {
		return new NoOperation(-1);
	}

	override clone(): NoOperation {
		return new NoOperation(this.baseVersion);
	}
}
