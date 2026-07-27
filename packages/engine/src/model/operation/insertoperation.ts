// SPDX-License-Identifier: MIT

import type { Node } from '../node.js';
import { Position } from '../position.js';
import { RootElement } from '../rootelement.js';
import { Operation } from './operation.js';
import { nodeToJSON, positionToJSON } from './serialize.js';
import { RemoveOperation } from './removeoperation.js';

export class InsertOperation extends Operation {
	readonly type = 'insert' as const;
	readonly isDocumentOperation = true;
	readonly position: Position;
	readonly nodes: Node[];
	readonly shouldReceiveAttributes: boolean;

	constructor(baseVersion: number, position: Position, nodes: Node[], shouldReceiveAttributes = false) {
		super(baseVersion);
		this.position = position;
		this.nodes = nodes;
		this.shouldReceiveAttributes = shouldReceiveAttributes;
	}

	_execute(): void {
		const parent = this.position.parent;
		const clampedOffset = Math.min(this.position.offset, parent.maxOffset);
		const index = clampedOffset === parent.maxOffset ? parent.childCount : parent.offsetToIndex(clampedOffset);
		parent._insertChild(index, this.nodes);
	}

	getReversed(): Operation {
		const root = this.position.root;
		if (!(root instanceof RootElement)) {
			throw new Error(
				'InsertOperation.getReversed: position root is not a RootElement (DocumentFragment is not undoable)',
			);
		}
		const graveyard = root.document.graveyard;
		const graveEnd = Position.fromParentAndOffset(graveyard, graveyard.maxOffset);
		const totalOffsetSize = this.nodes.reduce((s, n) => s + n.offsetSize, 0);
		return new RemoveOperation(-1, this.position, totalOffsetSize, graveEnd);
	}

	override clone(): InsertOperation {
		return new InsertOperation(this.baseVersion, this.position, [...this.nodes], this.shouldReceiveAttributes);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			position: positionToJSON(this.position),
			nodes: this.nodes.map(nodeToJSON),
			shouldReceiveAttributes: this.shouldReceiveAttributes,
		};
	}
}
