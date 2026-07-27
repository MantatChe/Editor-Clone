// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import type ViewElement from './element.js';
import type { ViewDocumentFragment } from './documentfragment.js';

/**
 * Union type for any node or node-like in the view tree that can act as a
 * parent to other view nodes.
 */
export type ViewNodeParent = ViewElement | ViewDocumentFragment;

/**
 * Abstract base for every node in the view tree.
 *
 * The view tree mirrors the structure of the model tree but is strictly
 * separate — view nodes never reference model nodes directly. Mapping
 * between the two trees is handled by the `Mapper` (conversion layer).
 */
export default abstract class ViewNode {
	/** Back-reference to the owning view document. */
	document: ViewDocument | null = null;

	/**
	 * The UI element index is assigned by the view writer when the node is
	 * inserted into an {@link EditableElement}. It uniquely identifies this
	 * node within the root editable region for DOM reconciliation.
	 *
	 * @internal
	 */
	_uiKey: number | null = null;

	/**
	 * Each concrete subclass returns a unique numeric type tag so that
	 * renderers and converters can switch without `instanceof`.
	 */
	abstract readonly type: number;

	/**
	 * Semantic size of this node within the view tree. For text-like nodes
	 * this is the character count; for element-like nodes this is 1.
	 */
	abstract readonly offsetSize: number;

	private _parent: ViewNodeParent | null = null;

	get parent(): ViewNodeParent | null {
		return this._parent;
	}

	get index(): number | null {
		if (!this._parent) return null;
		const idx = this._parent.getChildIndex(this as unknown as ViewNode);
		return idx;
	}

	get nextSibling(): ViewNode | null {
		if (!this._parent) return null;
		const idx = this._parent.getChildIndex(this as unknown as ViewNode);
		if (idx === null) return null;
		return this._parent.getChild(idx + 1) ?? null;
	}

	get previousSibling(): ViewNode | null {
		if (!this._parent) return null;
		const idx = this._parent.getChildIndex(this as unknown as ViewNode);
		if (idx === null || idx === 0) return null;
		return this._parent.getChild(idx - 1) ?? null;
	}

	get root(): ViewNode | ViewDocumentFragment {
		let walker: ViewNode | ViewNodeParent = this as unknown as ViewNode;
		while ('parent' in walker && walker.parent !== null) {
			walker = walker.parent;
		}
		return walker as ViewNode | ViewDocumentFragment;
	}

	isAttached(): boolean {
		return this.document !== null;
	}

	/** @internal Set the parent reference. Called by ViewWriter / ContainerElement mutations. */
	_setParent(parent: ViewNodeParent | null): void {
		this._parent = parent;
	}
}
