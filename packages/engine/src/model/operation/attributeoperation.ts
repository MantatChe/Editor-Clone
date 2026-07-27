// SPDX-License-Identifier: MIT

import { Range } from '../range.js';
import { Element } from '../element.js';
import type { Node } from '../node.js';
import { Operation } from './operation.js';
import { rangeToJSON } from './serialize.js';

export class AttributeOperation extends Operation {
	readonly type = 'attribute' as const;
	readonly isDocumentOperation = true;
	readonly range: Range;
	readonly key: string;
	readonly oldValue: unknown;
	readonly newValue: unknown;

	constructor(baseVersion: number, range: Range, key: string, oldValue: unknown, newValue: unknown) {
		super(baseVersion);
		this.range = range;
		this.key = key;
		this.oldValue = oldValue;
		this.newValue = newValue;
	}

	_execute(): void {
		if (this.oldValue === this.newValue) return;
		for (const node of getAttributeTargets(this.range)) {
			if (this.newValue === null || this.newValue === undefined) {
				node._removeAttribute(this.key);
			} else {
				node._setAttribute(this.key, this.newValue);
			}
		}
	}

	getReversed(): Operation {
		return new AttributeOperation(-1, this.range, this.key, this.newValue, this.oldValue);
	}

	override clone(): AttributeOperation {
		return new AttributeOperation(this.baseVersion, this.range, this.key, this.oldValue, this.newValue);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			range: rangeToJSON(this.range),
			key: this.key,
			oldValue: this.oldValue,
			newValue: this.newValue,
		};
	}
}

function getAttributeTargets(range: Range): Node[] {
	const selectedElements = new Set<Element>();
	const targets: Node[] = [];

	for (const entry of range.getWalker()) {
		if (entry.type === 'elementEnd') continue;
		const node = entry.type === 'text' ? entry.item.textNode : entry.item;
		if (hasAncestorInSet(node, selectedElements)) continue;
		targets.push(node);
		if (node instanceof Element) selectedElements.add(node);
	}

	return targets;
}

function hasAncestorInSet(node: Node, ancestors: ReadonlySet<Element>): boolean {
	let parent = node.parent;
	while (parent instanceof Element) {
		if (ancestors.has(parent)) return true;
		parent = parent.parent;
	}
	return false;
}
