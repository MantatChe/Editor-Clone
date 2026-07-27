// SPDX-License-Identifier: MIT

import { Element } from '../element.js';
import { Position } from '../position.js';
import { Operation } from './operation.js';
import { positionToJSON } from './serialize.js';

export class RenameOperation extends Operation {
	readonly type = 'rename' as const;
	readonly isDocumentOperation = true;
	readonly position: Position;
	readonly oldName: string;
	readonly newName: string;

	constructor(baseVersion: number, position: Position, oldName: string, newName: string) {
		super(baseVersion);
		this.position = position;
		this.oldName = oldName;
		this.newName = newName;
	}

	_execute(): void {
		const element = this.position.nodeAfter;
		if (!(element instanceof Element)) throw new Error('RenameOperation: no element at position');
		const parent = element.parent;
		if (!parent) throw new Error('RenameOperation: element is detached');
		const idx = parent.getChildIndex(element);
		if (idx === null) throw new Error('RenameOperation: element not found in parent');
		const fresh = new Element(this.newName, element.getAttributes());
		parent._removeChildren(idx, 1);
		while (element.childCount > 0) {
			const [child] = element._removeChildren(0, 1);
			fresh._insertChild(fresh.childCount, child!);
		}
		parent._insertChild(idx, fresh);
	}

	getReversed(): Operation {
		return new RenameOperation(-1, this.position, this.newName, this.oldName);
	}

	override clone(): RenameOperation {
		return new RenameOperation(this.baseVersion, this.position, this.oldName, this.newName);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			position: positionToJSON(this.position),
			oldName: this.oldName,
			newName: this.newName,
		};
	}
}
