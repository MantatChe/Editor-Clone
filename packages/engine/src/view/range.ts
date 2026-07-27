// SPDX-License-Identifier: MIT

import type ViewNode from './node.js';
import ViewElement from './element.js';
import ViewPosition from './position.js';
import type { ViewDocumentFragment } from './documentfragment.js';
import AttributeElement from './attributeelement.js';

/**
 * A range in the view tree spanning from `start` to `end` within a common
 * root.
 */
export default class ViewRange {
	readonly start: ViewPosition;
	readonly end: ViewPosition;

	constructor(start: ViewPosition, end: ViewPosition) {
		this.start = start;
		this.end = end;
	}

	/** Create a collapsed range at the given offset inside parent. */
	static createCollapsed(parent: ViewElement | ViewDocumentFragment, offset: number): ViewRange {
		const pos = ViewPosition._fromParentAndOffset(parent, offset);
		return new ViewRange(pos, pos);
	}

	/** True when start and end refer to the same position. */
	get isCollapsed(): boolean {
		return this.start.isEqual(this.end);
	}

	/**
	 * The common ancestor element (or fragment) that contains both endpoints.
	 * Returns the deepest `ViewElement` whose subtree includes start and end.
	 */
	getCommonAncestor(): ViewElement | ViewDocumentFragment {
		if (this.start.parent === this.end.parent) return this.start.parent;
		let ancestor: ViewElement | ViewDocumentFragment = this.start.parent;
		while (true) {
			if (containsNode(ancestor, this.end)) return ancestor;
			if ('parent' in ancestor && (ancestor as ViewElement).parent) {
				ancestor = (ancestor as ViewElement).parent!;
			} else {
				return ancestor;
			}
		}
	}

	/**
	 * Returns an equivalent range with boundaries moved into the deepest
	 * fully-selected child wrappers.
	 *
	 * This is useful for examples such as `[<p><b>Bar</b>]</p>`, where the
	 * semantically selected content is `{Bar}` inside `<b>`, not the outer
	 * paragraph boundary. The original range is immutable and remains unchanged.
	 */
	getTrimmed(): ViewRange {
		let start = this.start;
		let end = this.end;
		let changed = true;

		while (changed) {
			changed = false;

			const startChild = getChildStartingAt(start.parent, start.offset);
			if (startChild instanceof ViewElement && positionIsInsideOrAtEnd(end, startChild)) {
				start = new ViewPosition(startChild, 0, start.stickiness);
				changed = true;
				continue;
			}

			const endChild = getChildEndingAt(end.parent, end.offset);
			if (endChild instanceof ViewElement && positionIsInsideOrAtStart(start, endChild)) {
				end = new ViewPosition(endChild, endChild.maxOffset, end.stickiness);
				changed = true;
			}
		}

		return new ViewRange(start, end);
	}
}

function containsNode(container: ViewElement | ViewDocumentFragment, pos: ViewPosition): boolean {
	let walker: ViewNode | ViewDocumentFragment | null = pos.parent;
	while (walker) {
		if (walker === container) return true;
		if ('parent' in (walker as ViewNode)) {
			walker = (walker as ViewNode).parent;
		} else {
			break;
		}
	}
	return false;
}

function getChildStartingAt(parent: ViewElement | ViewDocumentFragment, offset: number): ViewNode | null {
	let current = 0;
	for (const child of parent.getChildren()) {
		if (current === offset) return child;
		current += offsetSizeInParent(child);
		if (current > offset) return null;
	}
	return null;
}

function getChildEndingAt(parent: ViewElement | ViewDocumentFragment, offset: number): ViewNode | null {
	let current = 0;
	for (const child of parent.getChildren()) {
		current += offsetSizeInParent(child);
		if (current === offset) return child;
		if (current > offset) return null;
	}
	return null;
}

function offsetSizeInParent(child: ViewNode): number {
	return child instanceof AttributeElement ? child.maxOffset : child.offsetSize;
}

function positionIsInsideOrAtEnd(position: ViewPosition, element: ViewElement): boolean {
	if (position.parent === element) return true;
	return containsPosition(element, position) || positionIsAtElementBoundary(position, element, 'end');
}

function positionIsInsideOrAtStart(position: ViewPosition, element: ViewElement): boolean {
	if (position.parent === element) return true;
	return containsPosition(element, position) || positionIsAtElementBoundary(position, element, 'start');
}

function containsPosition(element: ViewElement, position: ViewPosition): boolean {
	let parent: ViewElement | ViewDocumentFragment | null = position.parent;
	while (parent) {
		if (parent === element) return true;
		parent = 'parent' in parent ? (parent.parent as ViewElement | ViewDocumentFragment | null) : null;
	}
	return false;
}

function positionIsAtElementBoundary(
	position: ViewPosition,
	element: ViewElement,
	boundary: 'start' | 'end',
): boolean {
	const parent = element.parent;
	if (!parent || position.parent !== parent) return false;
	let current = 0;
	for (const child of parent.getChildren()) {
		const start = current;
		current += offsetSizeInParent(child);
		if (child !== element) continue;
		return position.offset === (boundary === 'start' ? start : current);
	}
	return false;
}
