// SPDX-License-Identifier: MIT

import { RootElement } from '../rootelement.js';
import { Operation } from './operation.js';

export class RootAttributeOperation extends Operation {
	readonly type = 'rootAttribute' as const;
	readonly isDocumentOperation = true;
	readonly root: RootElement;
	readonly key: string;
	readonly oldValue: unknown;
	readonly newValue: unknown;

	constructor(baseVersion: number, root: RootElement, key: string, oldValue: unknown, newValue: unknown) {
		super(baseVersion);
		this.root = root;
		this.key = key;
		this.oldValue = oldValue;
		this.newValue = newValue;
	}

	_execute(): void {
		if (this.newValue === null || this.newValue === undefined) {
			this.root._removeAttribute(this.key);
		} else {
			this.root._setAttribute(this.key, this.newValue);
		}
	}

	getReversed(): Operation {
		return new RootAttributeOperation(-1, this.root, this.key, this.newValue, this.oldValue);
	}

	override clone(): RootAttributeOperation {
		return new RootAttributeOperation(this.baseVersion, this.root, this.key, this.oldValue, this.newValue);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			rootName: this.root.rootName,
			key: this.key,
			oldValue: this.oldValue,
			newValue: this.newValue,
		};
	}
}
