// SPDX-License-Identifier: MIT

import { Element } from '../element.js';
import { RootElement } from '../rootelement.js';
import { Position } from '../position.js';
import { Operation } from './operation.js';
import { positionToJSON } from './serialize.js';
import { MergeOperation } from './mergeoperation.js';

export class SplitOperation extends Operation {
	readonly type = 'split' as const;
	readonly isDocumentOperation = true;
	readonly splitPosition: Position;
	readonly howMany: number;
	readonly insertionPosition: Position;
	readonly graveyardPosition?: Position;

	constructor(
		baseVersion: number,
		splitPosition: Position,
		howMany: number,
		insertionPosition: Position,
		graveyardPosition?: Position,
	) {
		super(baseVersion);
		this.splitPosition = splitPosition;
		this.howMany = howMany;
		this.insertionPosition = insertionPosition;
		this.graveyardPosition = graveyardPosition;
	}

	_execute(): void {
		const container = this.splitPosition.parent;
		if (!(container instanceof Element) || !container.parent) {
			throw new Error('SplitOperation: position is not in a splittable element');
		}
		const clampedOff = Math.min(this.splitPosition.offset, container.maxOffset);
		const splitIndex =
			clampedOff === container.maxOffset ? container.childCount : container.offsetToIndex(clampedOff);
		let right: Element;
		if (this.graveyardPosition) {
			const node = this.graveyardPosition.nodeAfter;
			if (!(node instanceof Element)) throw new Error('SplitOperation: graveyard element not found');
			right = node;
			right._removeChildren(0, right.childCount);
			const gp = right.parent;
			if (gp) gp._removeChildren(gp.getChildIndex(right)!, 1);
		} else {
			right = new Element(container.name, container.getAttributes());
		}
		const tail = container._removeChildren(splitIndex, this.howMany);
		right._insertChild(0, tail);
		const grandparent = container.parent;
		const containerIdx = grandparent.getChildIndex(container);
		if (containerIdx === null) throw new Error('SplitOperation: container detached');
		grandparent._insertChild(containerIdx + 1, right);
	}

	getReversed(): Operation {
		const sourcePosition = this.insertionPosition;
		const targetEnd = Position.fromParentAndOffset(this.splitPosition.parent, this.splitPosition.parent.maxOffset);
		const root = this.splitPosition.root;
		if (!(root instanceof RootElement)) {
			throw new Error('SplitOperation.getReversed: position root is not a RootElement');
		}
		const graveEnd = Position.fromParentAndOffset(root.document.graveyard, root.document.graveyard.maxOffset);
		return new MergeOperation(-1, sourcePosition, this.howMany, targetEnd, sourcePosition, graveEnd);
	}

	override clone(): SplitOperation {
		return new SplitOperation(
			this.baseVersion,
			this.splitPosition,
			this.howMany,
			this.insertionPosition,
			this.graveyardPosition,
		);
	}

	protected override _extraJSON(): Record<string, unknown> {
		const base: Record<string, unknown> = {
			splitPosition: positionToJSON(this.splitPosition),
			howMany: this.howMany,
			insertionPosition: positionToJSON(this.insertionPosition),
		};
		if (this.graveyardPosition) base.graveyardPosition = positionToJSON(this.graveyardPosition);
		return base;
	}
}
