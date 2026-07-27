// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import ViewElement from './element.js';
import ViewText from './text.js';
import ViewNode from './node.js';
import ContainerElement from './containerelement.js';
import AttributeElement from './attributeelement.js';
import EmptyElement from './emptyelement.js';
import EditableElement from './editableelement.js';
import UIElement from './uielement.js';
import type ViewDocument from './document.js';
import type { ViewDocumentFragment } from './documentfragment.js';
import ViewPosition, { viewPositionContribution } from './position.js';
import ViewRange from './range.js';

export type DowncastAttributeValue = string | readonly string[];
export type DowncastChildInput = ViewNode | readonly ViewNode[] | Iterable<ViewNode>;
export interface DowncastElementOptions {
	readonly renderUnsafeAttributes?: readonly string[];
	/**
	 * Coalesce adjacent attribute wrappers with identical name, priority,
	 * attributes, and unsafe-rendering policy. This includes wrappers carrying
	 * `contenteditable="false"`; the opt-in is explicit and only combines
	 * rendering-equivalent siblings.
	 */
	readonly mergeSiblings?: boolean;
}

/**
 * DowncastWriter converts model changes (diffs) into view tree mutations.
 * It is used by the downcast dispatcher to keep the view in sync with the
 * model after every `change:data` event.
 */
export class DowncastWriter {
	readonly document: ViewDocument | null;

	constructor(viewDocument: ViewDocument | null = null) {
		this.document = viewDocument;
	}

	createContainerElement(
		name: string,
		attributesOrChildren?: Record<string, DowncastAttributeValue> | DowncastChildInput,
		children?: DowncastChildInput,
	): ContainerElement {
		const el = new ContainerElement(this.document, name);
		const attributes = isChildInput(attributesOrChildren) ? undefined : attributesOrChildren;
		const childInput = isChildInput(attributesOrChildren) ? attributesOrChildren : children;
		if (attributes) {
			for (const [key, value] of Object.entries(attributes)) {
				el._setAttribute(key, value);
			}
		}
		if (childInput) {
			el._insertChild(0, normalizeChildInput(childInput));
		}
		return el;
	}

	createAttributeElement(
		name: string,
		priority: number,
		attributes?: Record<string, DowncastAttributeValue>,
		options?: DowncastElementOptions,
	): AttributeElement {
		const el = new AttributeElement(this.document, name, priority);
		if (attributes) {
			for (const [key, value] of Object.entries(attributes)) {
				el._setAttribute(key, value);
			}
		}
		el._setUnsafeAttributesToRender(options?.renderUnsafeAttributes);
		el._setMergeSiblings(options?.mergeSiblings === true);
		return el;
	}

	createEmptyElement(name: string): EmptyElement {
		return new EmptyElement(this.document, name);
	}

	createUIElement(name: string): UIElement {
		return new UIElement(this.document, name);
	}

	/**
	 * Create a nested editable region. Caller-supplied attributes are
	 * applied verbatim; defaults follow the WAI-ARIA Authoring Practices
	 * for editable widgets: `role="textbox"`, `aria-multiline="true"`, and
	 * `contenteditable="true"`. Plugins materializing nested editables
	 * (widgets, captions) should use this factory rather than
	 * `createContainerElement`.
	 *
	 * @see https://www.w3.org/WAI/ARIA/apg/patterns/textbox/
	 * @see https://html.spec.whatwg.org/multipage/interaction.html#contenteditable
	 */
	createEditableElement(name = 'div', attributes?: Record<string, DowncastAttributeValue>): EditableElement {
		const el = new EditableElement(this.document, name);
		el._setAttribute('contenteditable', 'true');
		el._setAttribute('role', 'textbox');
		el._setAttribute('aria-multiline', 'true');
		if (attributes) {
			for (const [key, value] of Object.entries(attributes)) {
				el._setAttribute(key, value);
			}
		}
		return el;
	}

	createText(data: string): ViewText {
		return new ViewText(this.document, data);
	}

	insert(parent: ViewElement | ViewDocumentFragment, position: number, node: ViewNode): void {
		const index = offsetToChildIndex(parent, position);
		parent._insertChild(index, node);
		this._markChildren(parent);
	}

	append(parent: ViewElement | ViewDocumentFragment, node: ViewNode): void {
		parent._appendChild(node);
		this._markChildren(parent);
	}

	remove(node: ViewNode): void {
		const p = node.parent;
		if (!p) return;
		const idx = p.getChildIndex(node);
		if (idx !== null) p._removeChildren(idx, 1);
		this._markChildren(p);
	}

	clear(element: ViewElement): void {
		if (element.childCount > 0) {
			element._removeChildren(0, element.childCount);
		}
		this._markChildren(element);
	}

	setTextData(text: ViewText, data: string): void {
		text._setData(data);
		this.document?._markToSync('text', text);
	}

	setAttribute(element: ViewElement, key: string, value: string): void {
		if (element instanceof AttributeElement) {
			throw new EditorCloneError('engine:view-writer-cannot-set-attribute-on-attribute-element', {
				name: element.name,
				key,
				reason: 'Use createAttributeElement() with attributes or wrap() with a new AttributeElement.',
			});
		}
		element._setAttribute(key, value);
		this.document?._markToSync('attributes', element);
	}

	removeAttribute(element: ViewElement, key: string): void {
		element._removeAttribute(key);
		this.document?._markToSync('attributes', element);
	}

	/**
	 * Replace the attribute set of an {@link AttributeElement} created by this
	 * writer. Generic {@link setAttribute} intentionally rejects attribute
	 * elements so inline wrappers remain immutable by default; converters that
	 * own a wrapper can use this explicit method when model attributes change
	 * (for example link decorators that update `target`, `rel`, or classes).
	 */
	updateAttributeElementAttributes(
		element: AttributeElement,
		attributes: Readonly<Record<string, DowncastAttributeValue>>,
	): void {
		let changed = false;
		for (const [key, value] of Object.entries(attributes)) {
			const normalized = Array.isArray(value) ? value.join(' ') : value;
			if (element.getAttribute(key) === normalized) continue;
			element._setAttribute(key, value);
			changed = true;
		}
		for (const key of [...element.getAttributeKeys()]) {
			if (key in attributes) continue;
			element._removeAttribute(key);
			changed = true;
		}
		if (changed) this.document?._markToSync('attributes', element);
	}

	createPositionAt(parent: ViewElement | ViewDocumentFragment, offset: number): ViewPosition {
		return new ViewPosition(parent, offset);
	}

	createPositionBefore(node: ViewNode): ViewPosition {
		const p = node.parent;
		if (!p) throw new Error('DowncastWriter.createPositionBefore: node is detached');
		const idx = p.getChildIndex(node);
		if (idx === null) throw new Error('DowncastWriter.createPositionBefore: node not in parent');
		let off = 0;
		for (let i = 0; i < idx; i++) off += viewPositionContribution(p.getChild(i)!);
		return new ViewPosition(p, off);
	}

	createPositionAfter(node: ViewNode): ViewPosition {
		const p = node.parent;
		if (!p) throw new Error('DowncastWriter.createPositionAfter: node is detached');
		const idx = p.getChildIndex(node);
		if (idx === null) throw new Error('DowncastWriter.createPositionAfter: node not in parent');
		let off = 0;
		for (let i = 0; i <= idx; i++) off += viewPositionContribution(p.getChild(i)!);
		return new ViewPosition(p, off);
	}

	createRange(start: ViewPosition, end: ViewPosition): ViewRange {
		return new ViewRange(start, end);
	}

	wrap(range: ViewRange, element: AttributeElement): void {
		// Move range contents into the attribute element, then insert at the
		// start offset. Mirrors DOM Range surroundContents semantics.
		// @see https://dom.spec.whatwg.org/#dom-range-surroundcontents
		const parent = range.start.parent;
		if (!(parent instanceof ViewElement)) return;
		const startIdx = offsetToChildIndex(parent, range.start.offset);
		const endIdx = offsetToChildIndex(parent, range.end.offset);
		for (let i = startIdx; i < endIdx; i++) {
			const child = parent.getChild(startIdx);
			if (child) {
				parent._removeChildren(startIdx, 1);
				element._appendChild(child);
			}
		}
		parent._insertChild(startIdx, element);
		if (element._mergeSiblings) {
			this._mergeAttributeElementSiblings(parent, element);
		}
		this._markChildren(parent);
	}

	/**
	 * Inverse of {@link wrap}: if every node in `range` lies inside the same
	 * {@link AttributeElement} matching `element` (same name + priority),
	 * lift those nodes into the wrapper's parent and remove the wrapper.
	 * Used by attribute-removal downcast.
	 *
	 * Returns `true` if an unwrap occurred.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-node-removechild
	 */
	unwrap(range: ViewRange, element: AttributeElement): boolean {
		const wrapper = range.start.parent;
		if (!(wrapper instanceof AttributeElement)) return false;
		if (wrapper.name !== element.name) return false;
		if (wrapper.parent === null) return false;

		const grand = wrapper.parent;
		if (!(grand instanceof ViewElement)) return false;

		const idx = grand.getChildIndex(wrapper);
		if (idx === null) return false;

		const moved: ViewNode[] = [];
		while (wrapper.childCount > 0) {
			const child = wrapper.getChild(0)!;
			wrapper._removeChildren(0, 1);
			moved.push(child);
		}
		grand._removeChildren(idx, 1);
		for (let i = 0; i < moved.length; i++) {
			grand._insertChild(idx + i, moved[i]!);
		}
		this._markChildren(grand);
		return true;
	}

	private _markChildren(parent: ViewElement | ViewDocumentFragment): void {
		if (parent instanceof ViewElement) {
			this.document?._markToSync('children', parent);
		}
	}

	private _mergeAttributeElementSiblings(parent: ViewElement, element: AttributeElement): AttributeElement {
		let merged = element;
		let index = parent.getChildIndex(merged);
		if (index === null) return merged;

		const previous = index > 0 ? parent.getChild(index - 1) : undefined;
		if (previous instanceof AttributeElement && previous._isMergeCompatibleWith(merged)) {
			this._moveChildren(merged, previous);
			parent._removeChildren(index, 1);
			merged = previous;
			index--;
			this._markChildren(merged);
		}

		const next = parent.getChild(index + 1);
		if (next instanceof AttributeElement && merged._isMergeCompatibleWith(next)) {
			this._moveChildren(next, merged);
			parent._removeChildren(index + 1, 1);
			this._markChildren(merged);
		}

		return merged;
	}

	private _moveChildren(source: AttributeElement, target: AttributeElement): void {
		const children = [...source.getChildren()];
		if (children.length === 0) return;
		source._removeChildren(0, children.length);
		target._insertChild(target.childCount, children);
	}
}

function isChildInput(value: unknown): value is DowncastChildInput {
	return value instanceof ViewNode || Array.isArray(value) || isIterable(value);
}

function isIterable(value: unknown): value is Iterable<ViewNode> {
	return typeof value === 'object' && value !== null && Symbol.iterator in value;
}

function normalizeChildInput(input: DowncastChildInput): ViewNode[] {
	if (input instanceof ViewNode) return [input];
	return [...input];
}

function offsetToChildIndex(parent: ViewElement | ViewDocumentFragment, offset: number): number {
	let acc = 0;
	let idx = 0;
	for (const child of parent.getChildren()) {
		const next = acc + viewPositionContribution(child);
		if (offset <= acc) return idx;
		if (offset < next) return idx;
		acc = next;
		idx++;
	}
	return idx;
}
