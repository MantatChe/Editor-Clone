// SPDX-License-Identifier: MIT

import ViewElement from './element.js';
import type ViewNode from './node.js';
import ViewPosition from './position.js';
import ViewRange from './range.js';
import ViewText from './text.js';
import type ViewDocument from './document.js';
import { ViewDocumentFragment } from './documentfragment.js';
import ContainerElement from './containerelement.js';
import AttributeElement from './attributeelement.js';
import EmptyElement from './emptyelement.js';
import UIElement from './uielement.js';
import RawElement from './rawelement.js';
import EditableElement from './editableelement.js';

/**
 * Presentational writer that mutates the view tree directly without producing
 * Operations. Every mutation calls `_markToSync` on the owning View Document
 * so the renderer can apply minimal DOM updates on the next render frame.
 *
 * Note: structural mutations (`insert`, `append`, `remove`) mark **the parent
 * container**, not the moved/removed child. The renderer reconciles children
 * against the parent's DOM element.
 */
export class ViewWriter {
	readonly document: ViewDocument;

	constructor(viewDoc: ViewDocument) {
		this.document = viewDoc;
	}

	createContainerElement(name: string): ContainerElement {
		return new ContainerElement(this.document, name);
	}

	createAttributeElement(name: string, priority: number): AttributeElement {
		return new AttributeElement(this.document, name, priority);
	}

	createEmptyElement(name: string): EmptyElement {
		return new EmptyElement(this.document, name);
	}

	createUIElement(name: string): UIElement {
		return new UIElement(this.document, name);
	}

	createRawElement(name: string): RawElement {
		return new RawElement(this.document, name);
	}

	createEditableElement(name?: string): EditableElement {
		return new EditableElement(this.document, name);
	}

	createText(data: string): ViewText {
		return new ViewText(this.document, data);
	}

	insert(parent: ViewElement | ViewDocumentFragment, position: number, node: ViewNode): void {
		const index = this._offsetToChildIndex(parent, position);
		parent._insertChild(index, node);
		// Mark the PARENT — that is the DOM element the renderer needs to
		// reconcile children against. Marking the child would route a
		// ViewText through `_syncChildren`, which is a no-op for text.
		this._markParent(parent);
	}

	append(parent: ViewElement | ViewDocumentFragment, node: ViewNode): void {
		parent._appendChild(node);
		this._markParent(parent);
	}

	remove(nodes: ViewNode | Iterable<ViewNode>): void {
		const list = Array.isArray(nodes) ? nodes : [nodes];
		for (const node of list) {
			const p = node.parent;
			if (!p) continue;
			const idx = p.getChildIndex(node);
			if (idx !== null) p._removeChildren(idx, 1);
			this._markParent(p);
		}
	}

	/**
	 * Update a `ViewText`'s string data and mark it dirty.
	 */
	setTextData(text: ViewText, data: string): void {
		text._setData(data);
		this.document._markToSync('text', text);
	}

	setAttribute(element: ViewElement, key: string, value: string): void {
		element._setAttribute(key, value);
		this.document._markToSync('attributes', element);
	}

	removeAttribute(element: ViewElement, key: string): void {
		element._removeAttribute(key);
		this.document._markToSync('attributes', element);
	}

	createPositionAt(parent: ViewElement | ViewDocumentFragment, offset: number): ViewPosition {
		return new ViewPosition(parent, offset);
	}

	createPositionBefore(node: ViewNode): ViewPosition {
		const p = node.parent;
		if (!p) throw new Error('ViewWriter.createPositionBefore: node is detached');
		const idx = p.getChildIndex(node);
		if (idx === null) throw new Error('ViewWriter.createPositionBefore: node not in parent');
		let off = 0;
		for (let i = 0; i < idx; i++) off += p.getChild(i)!.offsetSize;
		return new ViewPosition(p, off);
	}

	createPositionAfter(node: ViewNode): ViewPosition {
		const p = node.parent;
		if (!p) throw new Error('ViewWriter.createPositionAfter: node is detached');
		const idx = p.getChildIndex(node);
		if (idx === null) throw new Error('ViewWriter.createPositionAfter: node not in parent');
		let off = 0;
		for (let i = 0; i <= idx; i++) off += p.getChild(i)!.offsetSize;
		return new ViewPosition(p, off);
	}

	createRange(start: ViewPosition, end: ViewPosition): ViewRange {
		return new ViewRange(start, end);
	}

	createRangeIn(element: ViewElement | ViewDocumentFragment): ViewRange {
		return new ViewRange(new ViewPosition(element, 0), new ViewPosition(element, element.maxOffset));
	}

	createRangeOn(node: ViewNode): ViewRange {
		const p = node.parent;
		if (!p) throw new Error('ViewWriter.createRangeOn: node is detached');
		return new ViewRange(this.createPositionBefore(node), this.createPositionAfter(node));
	}

	private _markParent(parent: ViewElement | ViewDocumentFragment): void {
		// DocumentFragment has no DOM binding, so nothing to mark.
		if (parent instanceof ViewDocumentFragment) return;
		this.document._markToSync('children', parent);
	}

	private _offsetToChildIndex(parent: ViewElement | ViewDocumentFragment, offset: number): number {
		let acc = 0;
		let idx = 0;
		for (const child of parent.getChildren()) {
			const next = acc + child.offsetSize;
			if (offset <= acc) return idx;
			if (offset < next) return idx;
			acc = next;
			idx++;
		}
		return idx;
	}
}
