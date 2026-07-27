// SPDX-License-Identifier: MIT

import ContainerElement from './containerelement.js';
import EmptyElement from './emptyelement.js';
import EditableElement from './editableelement.js';
import AttributeElement from './attributeelement.js';
import ViewElement from './element.js';
import UIElement from './uielement.js';
import RawElement from './rawelement.js';
import ViewNode from './node.js';
import ViewText from './text.js';
import ViewPosition, { viewPositionContribution } from './position.js';
import { isBlinkEngine, isWebKitEngine } from '../env/capabilities.js';
import type ViewDocument from './document.js';
import { setDomAttributeSafely } from './domattributes.js';

/**
 * A resolved native DOM boundary point — the `(node, offset)` pair consumed
 * by `Selection.setBaseAndExtent` / `Range.setStart`.
 *
 * @see https://dom.spec.whatwg.org/#concept-range-bp
 */
export interface DomBoundaryPoint {
	node: globalThis.Node;
	offset: number;
}

/**
 * Attribute used to mark filler `<br>` nodes that the engine inserts to keep
 * empty block-level containers visible in `contenteditable`. The attribute
 * name is project-specific to avoid collisions with foreign editor codebases.
 */
export const FILLER_ATTRIBUTE = 'data-editor-clone-filler';

/**
 * Zero-width space used as a filler in Firefox where `<br data-…-filler>` is
 * unavailable.
 */
export const ZERO_WIDTH_SPACE = '\u200b';

/**
 * Void HTML elements (self-closing tags). When the upcaster sees one of
 * these in the DOM it produces an {@link EmptyElement} rather than a
 * {@link ContainerElement}.
 */
const VOID_ELEMENT_NAMES = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'source',
	'track',
	'wbr',
]);

/**
 * Bidirectional converter between the view tree and the live DOM.
 *
 * ## Filler handling
 * - **WebKit / Blink**: collapsed blocks get `<br data-editor-clone-filler="true">`
 *   so the block has a visible height in contenteditable.
 * - **Firefox**: uses `\u200b` (zero-width space) at the end of the block.
 *
 * @see https://html.spec.whatwg.org/multipage/interaction.html#contenteditable
 *
 * ## Bind-back behaviour
 * `viewToDom` writes the produced DOM node back to `viewText._domText` /
 * `viewElement._domElement` so the renderer can locate the live DOM node
 * for subsequent in-place updates.
 *
 * ## Round-trip is intentionally lossy
 * `domToView(viewToDom(x))` is **not** guaranteed to recover `x` byte-for-byte.
 * In particular, `AttributeElement._priority` is not encoded in the DOM and
 * cannot be recovered. The upcaster always returns a {@link ContainerElement}
 * (or {@link EmptyElement} for void tags / {@link EditableElement} for
 * `[contenteditable]` containers); callers that need a different sub-type
 * must reconstitute it.
 */
export default class DomConverter {
	static readonly blockElements = Object.freeze([
		'address',
		'article',
		'aside',
		'blockquote',
		'body',
		'caption',
		'center',
		'dd',
		'details',
		'dialog',
		'dir',
		'div',
		'dl',
		'dt',
		'fieldset',
		'figcaption',
		'figure',
		'footer',
		'form',
		'h1',
		'h2',
		'h3',
		'h4',
		'h5',
		'h6',
		'header',
		'hgroup',
		'hr',
		'li',
		'main',
		'menu',
		'nav',
		'ol',
		'p',
		'pre',
		'section',
		'table',
		'tbody',
		'td',
		'tfoot',
		'th',
		'thead',
		'tr',
		'ul',
	] as const);

	static isBlockElement(name: string): boolean {
		return (DomConverter.blockElements as readonly string[]).includes(name.toLowerCase());
	}

	private readonly _viewDocument: ViewDocument;
	private readonly _domToViewMap = new WeakMap<globalThis.Node, ViewNode>();
	private _domDocument: globalThis.Document | null = null;

	constructor(viewDocument: ViewDocument) {
		this._viewDocument = viewDocument;
	}

	get domDocument(): globalThis.Document | null {
		if (this._domDocument) return this._domDocument;
		for (const root of this._viewDocument.roots.values()) {
			if (root._domElement?.ownerDocument) return root._domElement.ownerDocument;
		}
		return typeof document !== 'undefined' ? document : null;
	}

	/**
	 * Convert a view node (element, text, or a whole subtree) into a live
	 * DOM node and bind the result back to the view node.
	 */
	viewToDom(viewNode: ViewNode, domDoc?: globalThis.Document): globalThis.Node {
		const doc = domDoc ?? (typeof document !== 'undefined' ? document : undefined);
		if (!doc) throw new Error('DomConverter.viewToDom: no DOM document available');
		this._domDocument = doc;

		if (viewNode instanceof ViewText) {
			const domText = doc.createTextNode(viewNode.data);
			// Bind back so Renderer._syncText can update in place.
			viewNode._domText = domText;
			this._domToViewMap.set(domText, viewNode);
			return domText;
		}

		if (viewNode instanceof ViewElement) {
			const el = this._createDomElement(viewNode, doc);
			// Sync attributes from view → DOM
			for (const [key, value] of viewNode.getAttributes()) {
				setDomAttributeSafely(el, key, value, viewNode._shouldRenderUnsafeAttribute(key));
			}

			if (viewNode instanceof RawElement) {
				if (viewNode._domValue) {
					el.appendChild(viewNode._domValue);
					this._domToViewMap.set(viewNode._domValue, viewNode);
				}
			} else if (viewNode instanceof UIElement) {
				// Plugin-owned subtree — never recurse.
			} else if (viewNode instanceof EmptyElement) {
				// Void element — no children.
			} else {
				for (const child of viewNode.getChildren()) {
					el.appendChild(this.viewToDom(child, doc));
				}
				// Block-filler for empty containers
				if (viewNode instanceof ContainerElement && viewNode.isEmpty) {
					this._attachFiller(el, doc);
				}
			}

			// Bind back so Renderer._syncAttributes / _syncChildren can mutate in place.
			viewNode._domElement = el;
			this._domToViewMap.set(el, viewNode);
			return el;
		}

		throw new Error('DomConverter.viewToDom: unknown view node type');
	}

	/**
	 * Convert a live DOM node back into the corresponding view node.
	 *
	 * Heuristics:
	 * - text nodes → {@link ViewText}
	 * - filler `<br data-editor-clone-filler>` → empty {@link ViewText}
	 * - lone ZWSP text node → empty {@link ViewText}
	 * - elements in {@link VOID_ELEMENT_NAMES} → {@link EmptyElement}
	 * - elements with `[contenteditable]` → {@link EditableElement}
	 * - everything else → {@link ContainerElement}
	 */
	domToView(domNode: globalThis.Node): ViewNode | null {
		if (domNode.nodeType === 3) {
			const data = (domNode as globalThis.Text).data ?? '';
			if (data === ZERO_WIDTH_SPACE) {
				return new ViewText(this._viewDocument, '');
			}
			return new ViewText(this._viewDocument, data);
		}

		if (domNode.nodeType !== 1) return null;

		const el = domNode as HTMLElement;
		const tagName = el.tagName.toLowerCase();

		// Filler <br> collapses to an empty text node — keeps the model side
		// from learning about presentational fillers.
		if (tagName === 'br' && el.hasAttribute(FILLER_ATTRIBUTE)) {
			return new ViewText(this._viewDocument, '');
		}

		const element = this._createViewElement(el, tagName);

		// Copy attributes (skip the filler marker since it is presentational).
		for (let i = 0; i < el.attributes.length; i++) {
			const attr = el.attributes.item(i)!;
			if (attr.name === FILLER_ATTRIBUTE) continue;
			element._setAttribute(attr.name, attr.value);
		}

		// Recurse into children unless this is a void element.
		if (!(element instanceof EmptyElement)) {
			for (const child of domNode.childNodes) {
				const childView = this.domToView(child);
				if (childView) element._appendChild(childView);
			}
		}

		element._domElement = el;
		return element;
	}

	/**
	 * Look up the existing live view node that corresponds to a given DOM
	 * node, by scanning the editable root's subtree for a `_domElement` /
	 * `_domText` binding that matches.
	 *
	 * Returns `null` if no binding exists (which can happen if the DOM was
	 * mutated by something other than the engine).
	 */
	/** @internal Renderer hook for in-place DOM Text reuse — updates the
	 * `_domToViewMap` so `findCorrespondingViewNode` returns the live view
	 * text node, not the removed predecessor that still has its `_domText`
	 * pointing at the same DOM node. */
	_rebindDomTextToView(domText: globalThis.Text, viewText: ViewNode): void {
		this._domToViewMap.set(domText, viewText);
	}

	/** @internal Same as {@link _rebindDomTextToView} but for elements. Used
	 * by the renderer's positional slot reuse so an existing `<strong>` (or
	 * other attribute wrapper) keeps its DOM identity when the model rebuilds
	 * the surrounding ViewElement chain (`writer.wrap` always mints a fresh
	 * AttributeElement). */
	_rebindDomElementToView(domEl: globalThis.Element, viewEl: ViewNode): void {
		this._domToViewMap.set(domEl, viewEl);
	}

	findCorrespondingViewNode(domNode: globalThis.Node): ViewNode | null {
		const mapped = this._domToViewMap.get(domNode);
		if (mapped && this._isLiveViewNode(mapped)) return mapped;

		// Fallback: foreign DOM nodes not created by this converter.
		for (const root of this._viewDocument.roots.values()) {
			const found = this._scanForDomMatch(root, domNode);
			if (found) return found;
		}
		return null;
	}

	private _isLiveViewNode(viewNode: ViewNode): boolean {
		const root = viewNode.root;
		for (const attachedRoot of this._viewDocument.roots.values()) {
			if (root === attachedRoot) return true;
		}
		return false;
	}

	/**
	 * Translate a {@link ViewPosition} into a live native DOM boundary point
	 * `(node, offset)` using the `_domElement` / `_domText` bindings created
	 * by {@link viewToDom}. Inverse of
	 * {@link SelectionObserver._domToViewPosition}.
	 *
	 * Resolution rules (mirror DOM Range boundary-point semantics):
	 * - A view offset that falls inside (or at either edge of) a
	 *   {@link ViewText} child binds to that text node's DOM text node at the
	 *   corresponding character index. Binding to the text node — rather than
	 *   the element boundary — keeps round-trips with the native selection
	 *   stable (browsers report carets relative to text nodes).
	 * - Otherwise the boundary lands between element children and maps to the
	 *   parent's DOM element at the matching child index.
	 *
	 * Returns `null` when the parent (or a needed text child) has no live DOM
	 * binding yet — e.g. before the first render.
	 *
	 * @see https://dom.spec.whatwg.org/#concept-range-bp
	 */
	viewPositionToDom(viewPosition: ViewPosition): DomBoundaryPoint | null {
		const parent = viewPosition.parent;
		if (!(parent instanceof ViewElement)) return null;
		const domParent = parent._domElement;
		if (!domParent) return null;

		const offset = viewPosition.offset;
		let acc = 0;
		let domIndex = 0;
		for (const child of parent.getChildren()) {
			const next = acc + viewPositionContribution(child);
			if (child instanceof ViewText) {
				// Bind boundaries that touch or fall within the text node to
				// the live DOM text node.
				if (offset >= acc && offset <= next) {
					const domText = child._domText ?? this._recoverDomText(domParent, child);
					if (domText) {
						if (!child._domText) child._domText = domText;
						return { node: domText, offset: offset - acc };
					}
					// No bound text node: fall back to the element boundary.
					return { node: domParent, offset: domIndex };
				}
			} else if (child instanceof ViewElement) {
				if (offset > acc && offset < next) {
					return this.viewPositionToDom(ViewPosition._fromParentAndOffset(child, offset - acc));
				}
				if (offset === acc && shouldDrillIntoStartBoundary(child)) {
					return this.viewPositionToDom(ViewPosition._fromParentAndOffset(child, 0));
				}
				if (offset === acc) {
					return { node: domParent, offset: domIndex };
				}
				if (offset === next && domIndex === parent.childCount - 1 && shouldDrillIntoEndBoundary(child)) {
					return this.viewPositionToDom(ViewPosition._fromParentAndOffset(child, child.maxOffset));
				}
			}
			acc = next;
			domIndex += 1;
		}
		// Offset at (or past) the end: place after the last mapped child.
		return { node: domParent, offset: domIndex };
	}

	/** Re-bind a view text node after in-place DOM reconciliation. */
	private _recoverDomText(domParent: globalThis.Element, viewText: ViewText): globalThis.Text | null {
		for (const domChild of domParent.childNodes) {
			if (domChild.nodeType !== 3) continue;
			const text = domChild as globalThis.Text;
			if (text.data === viewText.data) return text;
		}
		for (const domChild of domParent.childNodes) {
			if (domChild.nodeType === 3) return domChild as globalThis.Text;
		}
		return null;
	}

	private _scanForDomMatch(viewNode: ViewNode, domNode: globalThis.Node): ViewNode | null {
		if (viewNode instanceof ViewText) {
			return viewNode._domText === domNode ? viewNode : null;
		}
		if (viewNode instanceof ViewElement) {
			if (viewNode._domElement === domNode) return viewNode;
			for (const child of viewNode.getChildren()) {
				const hit = this._scanForDomMatch(child, domNode);
				if (hit) return hit;
			}
		}
		return null;
	}

	/** @internal */
	_createFillerBr(doc?: globalThis.Document): HTMLBRElement {
		const d = doc ?? (typeof document !== 'undefined' ? document : undefined);
		if (!d) throw new Error('DomConverter: no document');
		const br = d.createElement('br');
		br.setAttribute(FILLER_ATTRIBUTE, 'true');
		return br;
	}

	/** @internal */
	_isFillerBr(node: globalThis.Node): boolean {
		return (
			node.nodeType === 1 &&
			(node as HTMLElement).tagName.toLowerCase() === 'br' &&
			(node as HTMLElement).hasAttribute(FILLER_ATTRIBUTE)
		);
	}

	/** @internal */
	_isZeroWidthSpace(text: string): boolean {
		return text === ZERO_WIDTH_SPACE;
	}

	private _createDomElement(viewNode: ViewElement, doc: globalThis.Document): HTMLElement {
		const el = doc.createElement(viewNode.name);
		if (viewNode instanceof EditableElement) {
			el.setAttribute('contenteditable', 'true');
		}
		return el;
	}

	private _createViewElement(domEl: HTMLElement, tagName: string): ViewElement {
		// `[contenteditable]` → EditableElement.
		if (domEl.hasAttribute('contenteditable')) {
			return new EditableElement(this._viewDocument, tagName);
		}
		// Void HTML elements → EmptyElement.
		if (VOID_ELEMENT_NAMES.has(tagName)) {
			return new EmptyElement(this._viewDocument, tagName);
		}
		// Default: ContainerElement. (AttributeElement priority cannot be
		// recovered from the DOM — see class JSDoc on lossy round-trip.)
		return new ContainerElement(this._viewDocument, tagName);
	}

	private _attachFiller(domElement: HTMLElement, doc: globalThis.Document): void {
		if (isWebKitEngine() || isBlinkEngine()) {
			domElement.appendChild(this._createFillerBr(doc));
		} else {
			// Gecko and unknown engines: zero-width space filler.
			domElement.appendChild(doc.createTextNode(ZERO_WIDTH_SPACE));
		}
	}
}

function shouldDrillIntoStartBoundary(element: ViewElement): boolean {
	return shouldDrillIntoInlineBoundary(element);
}

function shouldDrillIntoEndBoundary(element: ViewElement): boolean {
	return shouldDrillIntoInlineBoundary(element);
}

function shouldDrillIntoInlineBoundary(element: ViewElement): boolean {
	if (element instanceof AttributeElement) return true;
	if (element instanceof EditableElement) return true;
	if (!(element instanceof ContainerElement)) return false;
	return hasOnlyInlineTextContent(element);
}

function hasOnlyInlineTextContent(element: ViewElement): boolean {
	let sawContent = false;
	for (const child of element.getChildren()) {
		if (child instanceof ViewText) {
			sawContent = true;
			continue;
		}
		if (child instanceof AttributeElement && hasOnlyInlineTextContent(child)) {
			sawContent = true;
			continue;
		}
		return false;
	}
	return sawContent;
}
