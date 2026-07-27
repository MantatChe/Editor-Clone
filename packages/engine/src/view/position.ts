// SPDX-License-Identifier: MIT

import ViewElement from './element.js';
import EmptyElement from './emptyelement.js';
import AttributeElement from './attributeelement.js';
import type ViewNode from './node.js';
import ViewText from './text.js';
import type ViewDocument from './document.js';
import type { ViewDocumentFragment } from './documentfragment.js';

/**
 * Character-width of a view node when accumulating offsets for
 * {@link ViewPosition}. Container-like elements occupy one structural slot;
 * attribute elements are transparent wrappers and contribute their text width.
 */
export function viewPositionContribution(node: ViewNode): number {
	if (node instanceof ViewText) return node.data.length;
	if (node instanceof EmptyElement) return 1;
	if (node instanceof AttributeElement) return node.maxOffset;
	if (node instanceof ViewElement) return 1;
	return 0;
}

/**
 * Stickiness behaviour when a position needs to survive adjacent mutations.
 */
export type ViewPositionStickiness = 'toNone' | 'toNext' | 'toPrevious';

/**
 * A position in the view tree, exactly analogous to model `Position` but
 * operating on view nodes.
 *
 * Positions are immutable — every method returns a new instance.
 */
export default class ViewPosition {
	readonly parent: ViewElement | ViewDocumentFragment;
	readonly offset: number;
	readonly stickiness: ViewPositionStickiness;
	readonly document: ViewDocument | null;

	constructor(
		parent: ViewElement | ViewDocumentFragment,
		offset: number,
		stickiness: ViewPositionStickiness = 'toNone',
	) {
		this.parent = parent;
		this.offset = offset;
		this.stickiness = stickiness;
		this.document = (parent as { document?: ViewDocument | null }).document ?? null;
	}

	/** @internal */
	static _fromParentAndOffset(
		parent: ViewElement | ViewDocumentFragment,
		offset: number,
		stickiness: ViewPositionStickiness = 'toNone',
	): ViewPosition {
		return new ViewPosition(parent, offset, stickiness);
	}

	getShiftedBy(shift: number): ViewPosition {
		return new ViewPosition(this.parent, this.offset + shift, this.stickiness);
	}

	isEqual(other: ViewPosition): boolean {
		return this.parent === other.parent && this.offset === other.offset;
	}
}
