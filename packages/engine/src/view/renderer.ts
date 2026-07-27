// SPDX-License-Identifier: MIT

import { describeDomNode, describeViewSelection, inputProbe, isInputProbesEnabled } from '../debug/inputprobes.js';
import { scrollViewportToShowTarget } from '@editor-clone/utils';
import { restoreDomCaretAtCharOffset } from './domcaret.js';
import type ViewDocument from './document.js';
import DomConverter, { FILLER_ATTRIBUTE } from './domconverter.js';
import ContainerElement from './containerelement.js';
import AttributeElement from './attributeelement.js';
import EditableElement from './editableelement.js';
import ViewElement from './element.js';
import UIElement from './uielement.js';
import RawElement from './rawelement.js';
import ViewText from './text.js';
import { viewPositionContribution } from './position.js';
import type ViewPosition from './position.js';
import type ViewNode from './node.js';
import MutationObserver from './observer/mutationobserver.js';
import { setDomAttributeSafely } from './domattributes.js';

const EDITABLE_DOM_OWNED_ATTRIBUTES = new Set([
	'contenteditable',
	'role',
	'aria-multiline',
	'spellcheck',
	'autocorrect',
	'autocapitalize',
	'autocomplete',
	'data-editor-clone-editable',
	'style',
]);

const EDITABLE_CHROME_CLASSES = new Set(['ck', 'ck-content', 'ck-editor__editable']);
const VIRTUAL_ROOT_ATTRIBUTE = 'data-editor-clone-virtual-root';
const VIRTUAL_SPACER_ATTRIBUTE = 'data-editor-clone-virtual-spacer';
const VIRTUAL_ROOT_THRESHOLD = 600;
const VIRTUAL_ROOT_WINDOW_SIZE = 160;
const VIRTUAL_ROOT_BUFFER = 40;
const VIRTUAL_ROOT_ESTIMATED_BLOCK_HEIGHT = 28;
const VIRTUAL_FIND_STYLE_ID = 'editor-clone-virtual-find-style';

type VirtualFindDirection = 'next' | 'previous';

interface VirtualTextSegment {
	readonly node: ViewText;
	readonly start: number;
	readonly end: number;
}

interface VirtualTextPoint {
	readonly node: ViewText;
	readonly offset: number;
}

interface VirtualFindMatch {
	readonly blockIndex: number;
	readonly start: VirtualTextPoint;
	readonly end: VirtualTextPoint;
	readonly text: string;
}

export interface ScrollToSelectionOptions {
	readonly alignToTop?: boolean;
	readonly forceScroll?: boolean;
	readonly viewportOffset?: number;
	readonly toolbarOffset?: number;
}

/**
 * The Renderer synchronises the view tree with the live DOM using dirty
 * marking. Only nodes that have been marked via `_markToSync` on the view
 * document are touched — everything else is left alone.
 *
 * ## Composition guard
 * `viewDocument.isComposing` is the single source of truth. While `true`,
 * the renderer **never** mutates the DOM. All dirty markers stay in the
 * queue. After `compositionend`, {@link CompositionObserver} flips the
 * flag and triggers `render()` to flush everything.
 */
export default class Renderer {
	private _caretConfirmGeneration = 0;
	readonly domConverter: DomConverter;
	readonly viewDocument: ViewDocument;
	private _domRoot: HTMLElement | null = null;
	private _renderScheduled = false;
	private _rafId: number | null = null;
	private _virtualScrollScheduled = false;
	private _virtualScrollWindow: Window | null = null;
	private _virtualFindDocument: globalThis.Document | null = null;
	private _virtualFindPanel: HTMLElement | null = null;
	private _virtualFindInput: HTMLInputElement | null = null;
	private _virtualFindStatus: HTMLElement | null = null;
	private _virtualFindQuery = '';
	private _virtualFindMatches: VirtualFindMatch[] = [];
	private _virtualFindMatchIndex = -1;
	private _virtualFindActiveMatch: VirtualFindMatch | null = null;
	private _virtualRevealIndex: number | null = null;
	private readonly _virtualRootHeightCache = new WeakMap<ViewNode, number>();
	private _virtualAverageBlockHeight = VIRTUAL_ROOT_ESTIMATED_BLOCK_HEIGHT;
	private readonly _onVirtualScroll = (): void => {
		if (this._virtualScrollScheduled) return;
		this._virtualScrollScheduled = true;
		const run = () => {
			this._virtualScrollScheduled = false;
			if (!this._domRoot || this.isComposing) return;
			const rootEl = this.viewDocument.getRoot('main') as EditableElement | undefined;
			if (!rootEl || !this._shouldVirtualizeRoot(rootEl)) return;
			this.render();
		};
		if (typeof requestAnimationFrame === 'function') {
			requestAnimationFrame(run);
		} else {
			setTimeout(run, 0);
		}
	};
	private readonly _onVirtualFindKeydown = (event: globalThis.KeyboardEvent): void => {
		if (!this._domRoot) return;
		if (!(event.ctrlKey || event.metaKey)) return;
		if (event.altKey || event.key.toLowerCase() !== 'f') return;

		const rootEl = this.viewDocument.getRoot('main') as EditableElement | undefined;
		if (!rootEl || !this._shouldVirtualizeRoot(rootEl)) return;

		const target = event.target;
		const active = this._domRoot.ownerDocument?.activeElement ?? null;
		const eventInsideEditor = target instanceof globalThis.Node && this._domRoot.contains(target);
		const focusInsideEditor = active === this._domRoot || (!!active && this._domRoot.contains(active));
		const eventInsidePanel = target instanceof globalThis.Node && !!this._virtualFindPanel?.contains(target);
		if (!eventInsideEditor && !focusInsideEditor && !eventInsidePanel) return;

		event.preventDefault();
		event.stopPropagation();
		this._openVirtualFindPanel();
	};

	constructor(domConverter: DomConverter, viewDocument: ViewDocument) {
		this.domConverter = domConverter;
		this.viewDocument = viewDocument;
	}

	/**
	 * Whether the renderer is currently in the "do not touch the DOM" state.
	 * Mirrors `viewDocument.isComposing`.
	 */
	get isComposing(): boolean {
		return this.viewDocument.isComposing;
	}

	/**
	 * Attach the renderer to the live contenteditable DOM element.
	 */
	attachTo(domElement: HTMLElement): void {
		this._detachVirtualScrollListeners();
		this._domRoot = domElement;
		if (!domElement.hasAttribute('role')) {
			domElement.setAttribute('role', 'textbox');
		}
		if (!domElement.hasAttribute('aria-multiline')) {
			domElement.setAttribute('aria-multiline', 'true');
		}
		const editableRoot = this.viewDocument.getRoot('main');
		if (editableRoot instanceof ViewElement) {
			for (const attr of Array.from(domElement.attributes)) {
				editableRoot._setAttribute(attr.name, attr.value);
			}
			editableRoot._domElement = domElement;
		}
		this._attachVirtualScrollListeners(domElement);
		this._attachVirtualFindListeners(domElement);
	}

	destroy(): void {
		this.cancelScheduledRender();
		this.viewDocument.detachRenderer(this);
		this._detachVirtualScrollListeners();
		this._detachVirtualFindListeners();
		this._closeVirtualFindPanel();
		this._caretConfirmGeneration += 1;
		this._domRoot = null;
	}

	/** @internal */
	_getDomRoot(): HTMLElement | null {
		return this._domRoot;
	}

	/**
	 * Mark a view node as needing reconciliation on the next render.
	 */
	markToSync(type: 'text' | 'attributes' | 'children', node: ViewNode): void {
		this.viewDocument._markToSync(type, node);
	}

	/**
	 * Schedule a render on the next animation frame. Multiple calls between
	 * frames are coalesced into a single render pass.
	 */
	scheduleRender(): void {
		if (this._renderScheduled) return;
		if (typeof requestAnimationFrame !== 'function') {
			// SSR / test environment — render synchronously.
			this.render();
			return;
		}
		this._renderScheduled = true;
		this._rafId = requestAnimationFrame(() => {
			this._renderScheduled = false;
			this._rafId = null;
			this.render();
		});
	}

	/**
	 * Cancel any pending scheduled render.
	 */
	cancelScheduledRender(): void {
		if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
			cancelAnimationFrame(this._rafId);
		}
		this._rafId = null;
		this._renderScheduled = false;
	}

	/**
	 * Scroll the current collapsed view selection into the editable viewport.
	 *
	 * Returns true when the editable scroll position changed. The default keeps
	 * the historical nearest-edge behavior; `forceScroll` and `alignToTop`
	 * support toolbar flows that must reveal the caret even when it is already
	 * technically visible.
	 */
	scrollToSelection(options: ScrollToSelectionOptions = {}): boolean {
		if (!this._domRoot) return false;
		if (this._domRoot.hasAttribute('data-editor-clone-preserve-outer-scroll')) return false;
		const viewSelection = this.viewDocument.selection.getSelection();
		if (!viewSelection.isCollapsed) return false;
		const focus = viewSelection.focus;
		if (!focus) return false;
		const focusDom = this.domConverter.viewPositionToDom(focus);
		if (!focusDom) return false;
		const element = this._elementForSelectionDomPoint(focusDom);
		if (!element || element === this._domRoot) return false;

		if (!options.forceScroll && options.alignToTop !== true && typeof element.scrollIntoView === 'function') {
			element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
			return false;
		}

		return scrollViewportToShowTarget({
			viewport: this._domRoot,
			target: element,
			alignToTop: options.alignToTop,
			forceScroll: options.forceScroll,
			viewportOffset: options.viewportOffset,
			toolbarOffset: options.toolbarOffset,
		});
	}

	/**
	 * Apply all queued dirty markers as minimal DOM mutations.
	 *
	 * Skips entirely while `viewDocument.isComposing` is `true`.
	 */
	render(): void {
		if (this.isComposing) return;
		if (!this._domRoot) return;

		this.viewDocument._setRendererOutput(true);
		try {
			const mutObs = this.viewDocument.getObserver(MutationObserver);
			mutObs?.flush();

			const dirty = this.viewDocument._drainDirty();
			const syncedText = dirty.text.length > 0;

			for (const textNode of dirty.text) {
				this._syncText(textNode);
			}

			for (const node of dirty.attributes) {
				this._syncAttributes(node);
			}

			for (const node of dirty.children) {
				this._syncChildren(node);
			}

			mutObs?.flush();
			this._syncVirtualRootWindow();
			this._syncRenderedWhitespace();

			// After the view tree is reconciled, push the view selection to the
			// native DOM selection (model → DOM caret/selection rendering).
			this._renderSelection(syncedText);
		} finally {
			this.viewDocument._setRendererOutput(false);
		}
	}

	/**
	 * Write the view document's selection to the native DOM selection.
	 *
	 * Output-direction guards:
	 * - Skips entirely while `viewDocument.isComposing` (the IME owns the
	 *   caret during composition).
	 * - Skips unless the editable currently holds focus, so a model-driven
	 *   selection change can never steal focus or scroll-jump an unfocused
	 *   editor (e.g. on load).
	 * - Skips when the native selection already matches the target, which is
	 *   the terminating guard for the DOM ↔ model sync loop: a no-op
	 *   round-trip writes nothing and therefore fires no `selectionchange`.
	 *
	 * @see https://w3c.github.io/selection-api/#dom-selection-setbaseandextent
	 */
	private _renderSelection(syncedText = false): void {
		if (this.isComposing) return;
		if (!this._domRoot) return;

		const viewSelection = this.viewDocument.selection.getSelection();
		const anchor = viewSelection.anchor;
		const focus = viewSelection.focus;
		if (!anchor || !focus) return;

		const ownerDoc = this._domRoot.ownerDocument as globalThis.Document | null;
		const win = ownerDoc?.defaultView ?? (typeof window !== 'undefined' ? window : null);
		if (!win) return;

		// Only drive the DOM selection while the editable is focused.
		const active = ownerDoc?.activeElement ?? null;
		const focused = active === this._domRoot || (!!active && this._domRoot.contains(active));
		if (!focused) return;

		const anchorDom = this.domConverter.viewPositionToDom(anchor);
		const focusDom = this.domConverter.viewPositionToDom(focus);
		if (!anchorDom || !focusDom || !ownerDoc) return;

		const nativeSel = win.getSelection();
		if (!nativeSel) return;

		// Equality guard — never clobber an already-correct native selection.
		if (
			nativeSel.anchorNode === anchorDom.node &&
			nativeSel.anchorOffset === anchorDom.offset &&
			nativeSel.focusNode === focusDom.node &&
			nativeSel.focusOffset === focusDom.offset
		) {
			if (isInputProbesEnabled()) {
				inputProbe('renderer:selection', {
					action: 'skip-equal',
					view: describeViewSelection(viewSelection),
					dom: {
						anchorNode: describeDomNode(nativeSel.anchorNode),
						anchorOffset: nativeSel.anchorOffset,
						focusOffset: nativeSel.focusOffset,
					},
				});
			}
			// Blink/WebKit: `Text.data` sync + restoreDomCaret can update
			// `getSelection()` while the painted caret stays behind until rAF.
			if (syncedText && viewSelection.isCollapsed) {
				this._confirmCaretVisual(viewSelection);
			}
			this._scrollSelectionIntoView(viewSelection, focusDom);
			return;
		}

		if (isInputProbesEnabled()) {
			inputProbe('renderer:selection', {
				action: 'write',
				view: describeViewSelection(viewSelection),
				domBefore: {
					anchorNode: describeDomNode(nativeSel.anchorNode),
					anchorOffset: nativeSel.anchorOffset,
					focusOffset: nativeSel.focusOffset,
				},
				domAfter: {
					anchorNode: describeDomNode(anchorDom.node),
					anchorOffset: anchorDom.offset,
					focusOffset: focusDom.offset,
				},
			});
		}

		const wrote = this._applyNativeSelection(nativeSel, ownerDoc, anchorDom, focusDom);
		if (wrote && syncedText) {
			this._confirmCaretVisual(viewSelection);
		}
		if (wrote) {
			this._scrollSelectionIntoView(viewSelection, focusDom);
		}
	}

	private _applyNativeSelection(
		nativeSel: globalThis.Selection,
		ownerDoc: globalThis.Document,
		anchorDom: { node: globalThis.Node; offset: number },
		focusDom: { node: globalThis.Node; offset: number },
	): boolean {
		try {
			if (typeof nativeSel.setBaseAndExtent === 'function') {
				nativeSel.setBaseAndExtent(anchorDom.node, anchorDom.offset, focusDom.node, focusDom.offset);
			} else {
				const range = ownerDoc.createRange();
				range.setStart(anchorDom.node, anchorDom.offset);
				range.setEnd(focusDom.node, focusDom.offset);
				nativeSel.removeAllRanges();
				nativeSel.addRange(range);
			}
			return true;
		} catch {
			// Boundary points can momentarily reference detached nodes mid
			// reconciliation; the next render settles the selection.
			return false;
		}
	}

	private _scrollSelectionIntoView(
		viewSelection: ReturnType<typeof this.viewDocument.selection.getSelection>,
		focusDom: { node: globalThis.Node; offset: number },
	): void {
		if (!viewSelection.isCollapsed || !this._domRoot) return;
		if (this._domRoot.hasAttribute('data-editor-clone-preserve-outer-scroll')) return;
		const element = this._elementForSelectionDomPoint(focusDom);
		if (!element || element === this._domRoot) return;
		if (typeof element.scrollIntoView !== 'function') return;
		element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}

	private _elementForSelectionDomPoint(domPoint: { node: globalThis.Node; offset: number }): HTMLElement | null {
		if (domPoint.node.nodeType === 1) {
			const element = domPoint.node as HTMLElement;
			const child = element.childNodes.item(domPoint.offset);
			if (child instanceof HTMLElement && child.hasAttribute(FILLER_ATTRIBUTE)) return element;
			if (child instanceof HTMLElement) return child;
			if (element instanceof HTMLElement) return element;
		}

		const parent = domPoint.node.parentElement;
		return parent instanceof HTMLElement ? parent : null;
	}

	/**
	 * Re-apply the caret on the next frame using a character offset so the
	 * painted caret matches the logical position (Blink/WebKit/Gecko).
	 */
	private _confirmCaretVisual(viewSelection: ReturnType<typeof this.viewDocument.selection.getSelection>): void {
		if (!this._domRoot || typeof requestAnimationFrame !== 'function') return;
		const focus = viewSelection.focus;
		if (!focus || !viewSelection.isCollapsed) return;

		const charOffset = this._charOffsetForViewPosition(focus);
		if (charOffset === null) return;

		const generation = ++this._caretConfirmGeneration;
		requestAnimationFrame(() => {
			if (generation !== this._caretConfirmGeneration) return;
			if (this.isComposing || !this._domRoot) return;
			// Read the latest view focus: a follow-up event may have moved the
			// caret between this scheduling and paint. Only restore when the
			// painted position is actually stale.
			const liveSelection = this.viewDocument.selection.getSelection();
			if (!liveSelection.isCollapsed) return;
			const liveFocus = liveSelection.focus;
			const targetOffset = liveFocus ? (this._charOffsetForViewPosition(liveFocus) ?? charOffset) : charOffset;
			this.viewDocument._setRendererOutput(true);
			try {
				restoreDomCaretAtCharOffset(this._domRoot, targetOffset);
			} finally {
				this.viewDocument._setRendererOutput(false);
			}
		});
	}

	private _charOffsetForViewPosition(position: ViewPosition): number | null {
		if (!this._domRoot) return null;
		const point = this.domConverter.viewPositionToDom(position);
		if (!point) return null;
		// Character-offset restoration can only represent positions inside real
		// text nodes. Empty block carets map to an element boundary plus a visual
		// filler `<br>`; converting that to a character offset would collapse to
		// the previous text node and pull the caret back to the old paragraph.
		if (point.node.nodeType !== 3) return null;
		return domCharOffsetAtPoint(this._domRoot, point.node, point.offset);
	}

	/**
	 * Force a full re-render of the editable root, ignoring the dirty queue
	 * and the composition guard. Called on `compositionend`.
	 */
	forceRender(): void {
		if (!this._domRoot) return;
		this.cancelScheduledRender();
		const rootEl = this.viewDocument.getRoot('main') as EditableElement | undefined;
		if (!rootEl) return;

		const mutObs = this.viewDocument.getObserver(MutationObserver);
		mutObs?.flush();

		this.viewDocument._drainDirty();

		while (this._domRoot.firstChild) {
			this._domRoot.removeChild(this._domRoot.firstChild);
		}

		const ownerDoc = this._domRoot.ownerDocument as globalThis.Document | null;
		if (this._shouldVirtualizeRoot(rootEl)) {
			this._syncVirtualRootChildren(rootEl);
		} else {
			for (const child of rootEl.getChildren()) {
				const childDom = this.domConverter.viewToDom(child, ownerDoc ?? undefined);
				this._domRoot.appendChild(childDom);
			}
		}
		// Re-bind editable root.
		rootEl._domElement = this._domRoot;

		this._syncRenderedWhitespace();
		mutObs?.flush();
		this._renderSelection();
	}

	// --- Sync primitives ---

	private _syncText(textNode: ViewText): void {
		this._invalidateVirtualHeightFor(textNode);
		const domText = textNode._domText;
		if (!domText) return;
		if (domText.data !== textNode.data) {
			const caretOffset = this._viewCaretCharOffset();
			domText.data = textNode.data;
			// SO pattern: restore by character offset after programmatic mutation.
			if (caretOffset != null && this._domRoot) {
				restoreDomCaretAtCharOffset(this._domRoot, caretOffset);
			} else if (this._selectionTouchesText(textNode)) {
				this._renderSelection();
			}
		}
	}

	private _syncRenderedWhitespace(): void {
		const rootEl = this.viewDocument.getRoot('main') as EditableElement | undefined;
		if (!rootEl) return;
		this._syncRenderedWhitespaceInElement(rootEl);
	}

	private _syncRenderedWhitespaceInElement(element: ViewElement): void {
		let previousCollapsibleSpace = true;
		for (const child of element.getChildren()) {
			previousCollapsibleSpace = this._syncRenderedWhitespaceNode(child, previousCollapsibleSpace);
		}
	}

	private _syncRenderedWhitespaceNode(node: ViewNode, previousCollapsibleSpace: boolean): boolean {
		if (node instanceof ViewText) {
			const domText = node._domText;
			const rendered = renderTextForDomWhitespace(node.data, previousCollapsibleSpace);
			if (domText && domText.data !== rendered.text) {
				domText.data = rendered.text;
			}
			return rendered.previousCollapsibleSpace;
		}

		if (node instanceof AttributeElement) {
			let inlinePrevious = previousCollapsibleSpace;
			for (const child of node.getChildren()) {
				inlinePrevious = this._syncRenderedWhitespaceNode(child, inlinePrevious);
			}
			return inlinePrevious;
		}

		if (node instanceof ViewElement) {
			this._syncRenderedWhitespaceInElement(node);
		}
		return false;
	}

	private _viewCaretCharOffset(): number | null {
		const focus = this.viewDocument.selection.getSelection().focus;
		if (!focus || !this.viewDocument.selection.getSelection().isCollapsed) return null;
		return this._charOffsetForViewPosition(focus);
	}

	private _selectionTouchesText(textNode: ViewText): boolean {
		const focus = this.viewDocument.selection.getSelection().focus;
		if (!focus) return false;
		const parent = textNode.parent;
		if (!parent || focus.parent !== parent) return false;

		let acc = 0;
		for (const child of parent.getChildren()) {
			const next = acc + viewPositionContribution(child);
			if (child === textNode) {
				return focus.offset >= acc && focus.offset <= next;
			}
			acc = next;
		}
		return false;
	}

	private _syncAttributes(node: ViewNode): void {
		this._invalidateVirtualHeightFor(node);
		if (!(node instanceof ViewElement)) return;
		if (node instanceof UIElement || node instanceof RawElement) return;
		const domEl = node._domElement;
		if (!domEl) return;

		// 1. Remove DOM attributes that no longer exist on the view node.
		const viewAttrs = new Set<string>();
		for (const key of node.getAttributeKeys()) viewAttrs.add(key);

		// `contenteditable` is owned by EditableElement; never reconcile it as
		// a normal attribute.
		const isEditable = node instanceof EditableElement;

		for (let i = domEl.attributes.length - 1; i >= 0; i--) {
			const attr = domEl.attributes.item(i)!;
			if (isEditable && EDITABLE_DOM_OWNED_ATTRIBUTES.has(attr.name)) continue;
			if (isEditable && attr.name === 'class') continue;
			if (!viewAttrs.has(attr.name)) {
				domEl.removeAttribute(attr.name);
			}
		}

		// 2. Set / overwrite attributes that the view declares.
		for (const [key, value] of node.getAttributes()) {
			if (isEditable && key === 'class') continue;
			if (domEl.getAttribute(key) !== value) {
				setDomAttributeSafely(domEl, key, value, node._shouldRenderUnsafeAttribute(key));
			}
		}

		// 3. EditableElement — contenteditable + ARIA defaults.
		if (isEditable) {
			if (!domEl.hasAttribute('contenteditable')) {
				domEl.setAttribute('contenteditable', 'true');
			}
			if (node.hasAttribute('role')) {
				const role = node.getAttribute('role');
				if (role && domEl.getAttribute('role') !== role) {
					domEl.setAttribute('role', role);
				}
			} else if (!domEl.hasAttribute('role')) {
				domEl.setAttribute('role', 'textbox');
			}
			if (node.hasAttribute('aria-multiline')) {
				const multiline = node.getAttribute('aria-multiline');
				if (multiline && domEl.getAttribute('aria-multiline') !== multiline) {
					domEl.setAttribute('aria-multiline', multiline);
				}
			} else if (!domEl.hasAttribute('aria-multiline')) {
				domEl.setAttribute('aria-multiline', 'true');
			}
			if (node.hasAttribute('aria-readonly')) {
				domEl.setAttribute('aria-readonly', node.getAttribute('aria-readonly')!);
			}
			if (node.hasAttribute('aria-label')) {
				domEl.setAttribute('aria-label', node.getAttribute('aria-label')!);
			}
			this._syncEditableClassAttribute(domEl, node);
		}
	}

	private _syncEditableClassAttribute(domEl: HTMLElement, node: ViewElement): void {
		const declared = node.getAttribute('class') ?? '';
		const chrome = tokenizeClassName(domEl.getAttribute('class') ?? '').filter(token =>
			EDITABLE_CHROME_CLASSES.has(token),
		);
		const next = [...new Set([...chrome, ...tokenizeClassName(declared)])].join(' ');
		if (next) {
			domEl.setAttribute('class', next);
		} else {
			domEl.removeAttribute('class');
		}
	}

	/**
	 * Reconcile a parent's DOM children against its view children.
	 *
	 * Trims longest-common prefix and suffix before the positional walk so
	 * sibling reorder only touches the differing middle.
	 *
	 * @see https://dom.spec.whatwg.org/#interface-node
	 */
	private _syncChildren(node: ViewNode): void {
		this._invalidateVirtualHeightFor(node);
		if (!(node instanceof ViewElement)) return;
		if (node instanceof UIElement || node instanceof RawElement) return;
		const domEl = node._domElement;
		if (!domEl) return;

		if (node instanceof EditableElement && this._shouldVirtualizeRoot(node)) {
			this._syncVirtualRootChildren(node);
			return;
		}
		this._clearVirtualRootState(domEl);

		const ownerDoc = domEl.ownerDocument as globalThis.Document | null;
		const desired: ViewNode[] = [...node.getChildren()];
		const desiredDomNodes = new Map<ViewNode, globalThis.Node>();

		// Resolve each desired view child's DOM node. If it doesn't have one
		// yet, create it now so we can `insertBefore` later.
		//
		// Fragmentation guard (audit perf P4): the model's `_insertExtendText`
		// pattern (remove + insertText) produces brand-new ViewText runs on
		// every keystroke, and the bold downcast (`writer.wrap`) produces a
		// brand-new `<strong>` AttributeElement around them. Without reuse
		// the renderer would mint a fresh DOM Text + `<strong>` per keystroke
		// and the painted caret would lose its slot every frame. We rebind
		// existing DOM nodes (text and same-tag attribute wrappers) when a
		// fresh view child lands at the same index.
		const bindingSet = this._collectExistingBindings(desired);
		const reusedIndex = this._reuseSoleDomTextSlot(domEl, desired);
		for (let i = 0; i < desired.length; i++) {
			const viewChild = desired[i]!;
			const existing = this._existingDomFor(viewChild);
			if (existing && existing.parentNode === domEl) {
				desiredDomNodes.set(viewChild, existing);
				continue;
			}
			if (i === reusedIndex && viewChild instanceof ViewText && viewChild._domText) {
				desiredDomNodes.set(viewChild, viewChild._domText);
				continue;
			}
			const reusedSlot = this._tryReuseDomSlot(domEl, i, viewChild, bindingSet);
			if (reusedSlot) {
				desiredDomNodes.set(viewChild, reusedSlot);
				continue;
			}
			const fresh = this.domConverter.viewToDom(viewChild, ownerDoc ?? undefined);
			desiredDomNodes.set(viewChild, fresh);
		}

		// Walk the desired order left-to-right. `insertBefore()` moves an
		// already-existing DOM node when it is currently further to the right,
		// so a stale middle child is naturally pushed to the tail and removed
		// below. A prefix/suffix trim looks tempting, but it is wrong for
		// pure middle deletions:
		//   DOM:     A B X C D
		//   desired: A B   C D
		// If `C D` is treated as a matched suffix and only the tail is
		// truncated, `D` is removed instead of stale `X`.
		for (let i = 0; i < desired.length; i++) {
			const viewChild = desired[i]!;
			const wantDom = desiredDomNodes.get(viewChild)!;
			const haveDom = domEl.childNodes.item(i);
			if (haveDom !== wantDom) {
				domEl.insertBefore(wantDom, haveDom);
			}
		}

		// Drop any leftover DOM nodes after the desired length.
		while (domEl.childNodes.length > desired.length) {
			domEl.removeChild(domEl.childNodes.item(desired.length)!);
		}

		// Re-attach filler if the container is now empty.
		if (desired.length === 0 && (node instanceof ContainerElement || node instanceof EditableElement)) {
			domEl.appendChild(this.domConverter._createFillerBr(ownerDoc ?? undefined));
		}
	}

	/** Snapshot which DOM nodes the live desired children already own so the
	 * positional reuse pass never steals a node that another sibling needs. */
	private _collectExistingBindings(desired: ViewNode[]): Set<globalThis.Node> {
		const set = new Set<globalThis.Node>();
		for (const v of desired) {
			const dom = this._existingDomFor(v);
			if (dom) set.add(dom);
		}
		return set;
	}

	/**
	 * Positional reuse for a fresh view child at `index`: if the DOM at the
	 * same index is a Text node (for fresh ViewText) or an element with the
	 * same tag and same priority (for fresh AttributeElement wrappers), mutate
	 * and rebind in place instead of replacing.
	 *
	 * Returns the reused DOM node, or `null` if no safe reuse is possible.
	 */
	private _tryReuseDomSlot(
		parentDom: globalThis.Element,
		index: number,
		viewChild: ViewNode,
		bindingSet: Set<globalThis.Node>,
	): globalThis.Node | null {
		const domChild = parentDom.childNodes.item(index);
		if (!domChild) return null;
		if (bindingSet.has(domChild)) return null;

		if (viewChild instanceof ViewText) {
			if (domChild.nodeType !== 3) return null;
			const domText = domChild as globalThis.Text;
			if (domText.data !== viewChild.data) {
				domText.data = viewChild.data;
			}
			viewChild._domText = domText;
			this.domConverter._rebindDomTextToView(domText, viewChild);
			return domText;
		}

		if (viewChild instanceof ViewElement) {
			if (viewChild instanceof UIElement || viewChild instanceof RawElement) return null;
			if (domChild.nodeType !== 1) return null;
			const domEl = domChild as globalThis.HTMLElement;
			if (domEl.tagName.toLowerCase() !== viewChild.name) return null;
			viewChild._domElement = domEl;
			this.domConverter._rebindDomElementToView(domEl, viewChild);
			// The rebound DOM still holds the predecessor's children/attrs.
			// Recurse so the inner DOM Text (e.g. `<strong>#text("c")`) gets
			// mutated to the new ViewText's data instead of being orphaned.
			this._syncAttributes(viewChild);
			this._syncChildren(viewChild);
			return domEl;
		}

		return null;
	}

	/**
	 * Reuse the parent's single DOM Text child when the new desired tree is
	 * also a single fresh ViewText. Mutates `.data` in place and rebinds
	 * the DomConverter map so `findCorrespondingViewNode` resolves to the
	 * live view text — not the dangling pre-reuse one. Returns the reused
	 * index, or `-1`.
	 *
	 * Scope is intentionally narrow (1 child only) so we never reuse a
	 * DOM Text into a slot where the desired child is actually an element,
	 * and we never tamper with bold/inline wrappers.
	 */
	private _reuseSoleDomTextSlot(parentDom: globalThis.Element, desired: ViewNode[]): number {
		if (desired.length !== 1) return -1;
		const viewChild = desired[0]!;
		if (!(viewChild instanceof ViewText)) return -1;
		if (viewChild._domText) return -1;
		if (parentDom.childNodes.length !== 1) return -1;
		const domChild = parentDom.childNodes.item(0);
		if (!domChild || domChild.nodeType !== 3) return -1;
		const domText = domChild as globalThis.Text;
		if (domText.data !== viewChild.data) {
			domText.data = viewChild.data;
		}
		viewChild._domText = domText;
		this.domConverter._rebindDomTextToView(domText, viewChild);
		return 0;
	}

	private _existingDomFor(viewNode: ViewNode): globalThis.Node | null {
		if (viewNode instanceof ViewText) return viewNode._domText;
		if (viewNode instanceof ViewElement) return viewNode._domElement;
		return null;
	}

	private _attachVirtualScrollListeners(domElement: HTMLElement): void {
		domElement.addEventListener('scroll', this._onVirtualScroll, { passive: true });
		const win = domElement.ownerDocument.defaultView ?? (typeof window !== 'undefined' ? window : null);
		if (win) {
			win.addEventListener('scroll', this._onVirtualScroll, { passive: true });
			this._virtualScrollWindow = win;
		}
	}

	private _detachVirtualScrollListeners(): void {
		if (this._domRoot) {
			this._domRoot.removeEventListener('scroll', this._onVirtualScroll);
		}
		if (this._virtualScrollWindow) {
			this._virtualScrollWindow.removeEventListener('scroll', this._onVirtualScroll);
			this._virtualScrollWindow = null;
		}
		this._virtualScrollScheduled = false;
	}

	private _attachVirtualFindListeners(domElement: HTMLElement): void {
		this._detachVirtualFindListeners();
		const doc = domElement.ownerDocument as globalThis.Document | null;
		if (!doc) return;
		doc.addEventListener('keydown', this._onVirtualFindKeydown, true);
		this._virtualFindDocument = doc;
	}

	private _detachVirtualFindListeners(): void {
		if (this._virtualFindDocument) {
			this._virtualFindDocument.removeEventListener('keydown', this._onVirtualFindKeydown, true);
		}
		this._virtualFindDocument = null;
	}

	private _syncVirtualRootWindow(): void {
		const rootEl = this.viewDocument.getRoot('main') as EditableElement | undefined;
		if (!rootEl || !this._shouldVirtualizeRoot(rootEl)) return;
		this._syncVirtualRootChildren(rootEl);
	}

	private _shouldVirtualizeRoot(node: ViewNode): boolean {
		return (
			node instanceof EditableElement &&
			node === this.viewDocument.getRoot('main') &&
			node.childCount > VIRTUAL_ROOT_THRESHOLD &&
			node._domElement === this._domRoot
		);
	}

	private _syncVirtualRootChildren(rootEl: EditableElement): void {
		const domEl = rootEl._domElement;
		if (!domEl) return;

		const desired = [...rootEl.getChildren()];
		const windowRange = this._computeVirtualRootWindow(rootEl, desired);
		const visible = desired.slice(windowRange.start, windowRange.end);
		const visibleSet = new Set(visible);
		const ownerDoc = domEl.ownerDocument as globalThis.Document | null;
		const before = this._ensureVirtualSpacer(domEl, 'before', ownerDoc ?? undefined);
		const after = this._ensureVirtualSpacer(domEl, 'after', ownerDoc ?? undefined);
		const beforeHeight = this._estimateVirtualRangeHeight(desired, 0, windowRange.start, domEl);
		const afterHeight = this._estimateVirtualRangeHeight(desired, windowRange.end, desired.length, domEl);

		domEl.setAttribute(VIRTUAL_ROOT_ATTRIBUTE, 'true');
		domEl.setAttribute('data-editor-clone-virtual-total', String(desired.length));
		domEl.setAttribute('data-editor-clone-virtual-start', String(windowRange.start));
		domEl.setAttribute('data-editor-clone-virtual-end', String(windowRange.end));
		domEl.setAttribute('data-editor-clone-virtual-before-height', String(Math.round(beforeHeight)));
		domEl.setAttribute('data-editor-clone-virtual-after-height', String(Math.round(afterHeight)));

		before.style.height = `${beforeHeight}px`;
		after.style.height = `${afterHeight}px`;

		for (const child of desired) {
			if (!visibleSet.has(child)) {
				this._clearDomBindings(child);
			}
		}

		const desiredDomNodes = new Map<ViewNode, globalThis.Node>();
		const bindingSet = this._collectExistingBindings(visible);
		for (let i = 0; i < visible.length; i++) {
			const viewChild = visible[i]!;
			const existing = this._existingDomFor(viewChild);
			if (existing && existing.parentNode === domEl) {
				desiredDomNodes.set(viewChild, existing);
				continue;
			}
			const reusedSlot = this._tryReuseDomSlot(domEl, i + 1, viewChild, bindingSet);
			if (reusedSlot) {
				desiredDomNodes.set(viewChild, reusedSlot);
				continue;
			}
			desiredDomNodes.set(viewChild, this.domConverter.viewToDom(viewChild, ownerDoc ?? undefined));
		}

		if (domEl.firstChild !== before) {
			domEl.insertBefore(before, domEl.firstChild);
		}

		for (let i = 0; i < visible.length; i++) {
			const viewChild = visible[i]!;
			const wantDom = desiredDomNodes.get(viewChild)!;
			const haveDom = domEl.childNodes.item(i + 1);
			if (haveDom !== wantDom) {
				domEl.insertBefore(wantDom, haveDom);
			}
		}

		const afterIndex = visible.length + 1;
		if (domEl.childNodes.item(afterIndex) !== after) {
			domEl.insertBefore(after, domEl.childNodes.item(afterIndex));
		}

		while (domEl.childNodes.length > afterIndex + 1) {
			domEl.removeChild(domEl.childNodes.item(afterIndex + 1)!);
		}
		this._measureVisibleVirtualHeights(visible);
		this._syncVirtualFindHighlight(rootEl, desiredDomNodes);
	}

	private _clearDomBindings(viewNode: ViewNode): void {
		if (viewNode instanceof ViewText) {
			viewNode._domText = null;
			return;
		}
		if (viewNode instanceof ViewElement) {
			viewNode._domElement = null;
			for (const child of viewNode.getChildren()) {
				this._clearDomBindings(child);
			}
		}
	}

	private _computeVirtualRootWindow(
		rootEl: EditableElement,
		desired: ViewNode[],
	): { start: number; end: number } {
		const totalChildren = desired.length;
		const selectionIndex = this._selectionTopLevelIndex(rootEl);
		const scrollStart = this._scrollTopBlockIndex(rootEl, desired);
		let preferredStart = Math.max(0, scrollStart - VIRTUAL_ROOT_BUFFER);
		if (this._virtualRevealIndex !== null) {
			preferredStart = Math.max(0, this._virtualRevealIndex - VIRTUAL_ROOT_BUFFER);
		} else if (scrollStart === 0 && selectionIndex >= 0) {
			preferredStart = Math.max(0, selectionIndex - VIRTUAL_ROOT_BUFFER);
		}
		const start = clamp(
			preferredStart,
			0,
			Math.max(0, totalChildren - VIRTUAL_ROOT_WINDOW_SIZE),
		);
		const end = Math.min(totalChildren, start + VIRTUAL_ROOT_WINDOW_SIZE);
		return { start, end };
	}

	private _selectionTopLevelIndex(rootEl: EditableElement): number {
		const selection = this.viewDocument.selection.getSelection();
		let focus = selection.focus ?? selection.anchor;
		if (!focus) return -1;

		if (focus.parent === rootEl) {
			return this._rootChildIndexAtOffset(rootEl, focus.offset);
		}

		let parent = focus.parent;
		while (parent instanceof ViewElement && parent.parent) {
			if (parent.parent === rootEl) {
				return rootEl.getChildIndex(parent) ?? -1;
			}
			parent = parent.parent;
		}
		return -1;
	}

	private _rootChildIndexAtOffset(rootEl: EditableElement, offset: number): number {
		let acc = 0;
		let index = 0;
		for (const child of rootEl.getChildren()) {
			const next = acc + viewPositionContribution(child);
			if (offset <= acc) return index;
			if (offset < next) return index;
			acc = next;
			index += 1;
		}
		return Math.max(0, rootEl.childCount - 1);
	}

	private _scrollTopBlockIndex(rootEl: EditableElement, desired: ViewNode[]): number {
		if (!this._domRoot) return 0;
		const localScroll = this._domRoot.scrollTop;
		if (localScroll > 0) {
			return this._virtualBlockIndexAtHeight(desired, localScroll, rootEl._domElement ?? this._domRoot);
		}
		const win = this._domRoot.ownerDocument.defaultView ?? (typeof window !== 'undefined' ? window : null);
		if (!win) return 0;
		const rect = this._domRoot.getBoundingClientRect();
		const scrollTop = Math.max(0, -rect.top);
		return this._virtualBlockIndexAtHeight(desired, scrollTop, rootEl._domElement ?? this._domRoot);
	}

	private _ensureVirtualSpacer(
		root: HTMLElement,
		kind: 'before' | 'after',
		doc?: globalThis.Document,
	): HTMLElement {
		const existing = root.querySelector<HTMLElement>(
			`:scope > [${VIRTUAL_SPACER_ATTRIBUTE}="${kind}"]`,
		);
		if (existing) return existing;
		const spacer = (doc ?? document).createElement('div');
		spacer.setAttribute(VIRTUAL_SPACER_ATTRIBUTE, kind);
		spacer.setAttribute('contenteditable', 'false');
		spacer.setAttribute('aria-hidden', 'true');
		Object.assign(spacer.style, {
			minHeight: '0',
			pointerEvents: 'none',
			overflow: 'hidden',
		});
		return spacer;
	}

	private _clearVirtualRootState(domEl: HTMLElement): void {
		if (!domEl.hasAttribute(VIRTUAL_ROOT_ATTRIBUTE)) return;
		domEl.removeAttribute(VIRTUAL_ROOT_ATTRIBUTE);
		domEl.removeAttribute('data-editor-clone-virtual-total');
		domEl.removeAttribute('data-editor-clone-virtual-start');
		domEl.removeAttribute('data-editor-clone-virtual-end');
		domEl.removeAttribute('data-editor-clone-virtual-before-height');
		domEl.removeAttribute('data-editor-clone-virtual-after-height');
	}

	private _virtualBlockIndexAtHeight(desired: ViewNode[], targetHeight: number, domRoot: HTMLElement): number {
		if (targetHeight <= 0) return 0;
		let acc = 0;
		for (let i = 0; i < desired.length; i++) {
			const next = acc + this._virtualBlockHeight(desired[i]!, domRoot);
			if (targetHeight < next) return i;
			acc = next;
		}
		return Math.max(0, desired.length - 1);
	}

	private _estimateVirtualRangeHeight(
		desired: ViewNode[],
		start: number,
		end: number,
		domRoot: HTMLElement,
	): number {
		let total = 0;
		for (let i = start; i < end; i++) {
			total += this._virtualBlockHeight(desired[i]!, domRoot);
		}
		return Math.max(0, Math.round(total));
	}

	private _virtualBlockHeight(node: ViewNode, domRoot: HTMLElement): number {
		const cached = this._virtualRootHeightCache.get(node);
		if (cached !== undefined) return cached;
		return this._estimateVirtualBlockHeight(node, domRoot);
	}

	private _estimateVirtualBlockHeight(node: ViewNode, domRoot: HTMLElement): number {
		if (node instanceof ViewElement) {
			const imageHeight = this._estimateImageLikeHeight(node, domRoot);
			if (imageHeight !== null) return imageHeight;
			if (node.name === 'table') return Math.max(96, this._virtualTextLength(node) * 0.35 + 56);
			if (node.name === 'pre' || node.name === 'code') {
				const lines = Math.max(1, this._virtualTextLength(node) / Math.max(24, this._charsPerVirtualLine(domRoot) * 0.8));
				return 20 + Math.ceil(lines) * this._computedLineHeight(domRoot);
			}
		}

		const textLength = Math.max(1, this._virtualTextLength(node));
		const lines = Math.max(1, Math.ceil(textLength / this._charsPerVirtualLine(domRoot)));
		const lineHeight = this._computedLineHeight(domRoot);
		const blockPadding = node instanceof ViewElement && /^h[1-6]$/i.test(node.name) ? 18 : 8;
		const headingBoost = node instanceof ViewElement && /^h[1-6]$/i.test(node.name) ? 1.25 : 1;
		return Math.max(this._virtualAverageBlockHeight, Math.ceil(lines * lineHeight * headingBoost + blockPadding));
	}

	private _measureVisibleVirtualHeights(visible: ViewNode[]): void {
		let measuredTotal = 0;
		let measuredCount = 0;
		for (const child of visible) {
			const domNode = this._existingDomFor(child);
			const height = this._measureDomHeight(domNode);
			if (height <= 0) continue;
			this._virtualRootHeightCache.set(child, height);
			measuredTotal += height;
			measuredCount += 1;
			this._watchVirtualMediaLoads(domNode, child);
		}
		if (measuredCount > 0) {
			this._virtualAverageBlockHeight = clamp(measuredTotal / measuredCount, 18, 640);
		}
	}

	private _measureDomHeight(domNode: globalThis.Node | null): number {
		if (!domNode || domNode.nodeType !== 1) return 0;
		const el = domNode as HTMLElement;
		const rect = el.getBoundingClientRect();
		if (rect.height <= 0) return 0;
		const win = el.ownerDocument.defaultView;
		const style = win?.getComputedStyle(el);
		const marginTop = parseFloat(style?.marginTop ?? '0') || 0;
		const marginBottom = parseFloat(style?.marginBottom ?? '0') || 0;
		return Math.max(1, rect.height + marginTop + marginBottom);
	}

	private _watchVirtualMediaLoads(domNode: globalThis.Node | null, viewNode: ViewNode): void {
		if (!domNode || domNode.nodeType !== 1) return;
		const element = domNode as HTMLElement;
		const media = [
			...(element.matches('img,iframe,video') ? [element] : []),
			...Array.from(element.querySelectorAll('img,iframe,video')),
		];
		for (const item of media) {
			if ((item as HTMLElement).dataset.editorCloneVirtualMeasured === 'true') continue;
			(item as HTMLElement).dataset.editorCloneVirtualMeasured = 'true';
			const rerender = () => {
				this._virtualRootHeightCache.delete(viewNode);
				if (!this.isComposing) this.render();
			};
			item.addEventListener('load', rerender, { once: true });
			item.addEventListener('error', rerender, { once: true });
		}
	}

	private _invalidateVirtualHeightFor(node: ViewNode): void {
		const topLevel = this._topLevelVirtualChildFor(node);
		if (topLevel) this._virtualRootHeightCache.delete(topLevel);
	}

	private _topLevelVirtualChildFor(node: ViewNode): ViewNode | null {
		const rootEl = this.viewDocument.getRoot('main');
		if (!rootEl) return null;
		let current: ViewNode | null = node;
		while (current?.parent instanceof ViewElement) {
			if (current.parent === rootEl) return current;
			current = current.parent;
		}
		return current === rootEl ? current : null;
	}

	private _virtualTextLength(node: ViewNode): number {
		if (node instanceof ViewText) return node.data.length;
		if (!(node instanceof ViewElement)) return 0;
		let total = 0;
		for (const child of node.getChildren()) total += this._virtualTextLength(child);
		return total;
	}

	private _charsPerVirtualLine(domRoot: HTMLElement): number {
		const width = Math.max(280, this._virtualBlockWidth(domRoot));
		return Math.max(20, Math.floor(width / 8));
	}

	private _virtualBlockWidth(domRoot: HTMLElement): number {
		const rect = domRoot.getBoundingClientRect();
		return Math.max(280, (domRoot.clientWidth || rect.width || 720) - 48);
	}

	private _computedLineHeight(domRoot: HTMLElement): number {
		const win = domRoot.ownerDocument.defaultView;
		const style = win?.getComputedStyle(domRoot);
		const raw = parseFloat(style?.lineHeight ?? '');
		if (Number.isFinite(raw) && raw > 0) return raw;
		const fontSize = parseFloat(style?.fontSize ?? '');
		return Number.isFinite(fontSize) && fontSize > 0 ? fontSize * 1.4 : 24;
	}

	private _estimateImageLikeHeight(node: ViewElement, domRoot: HTMLElement): number | null {
		const image = node.name === 'img' ? node : this._firstViewElement(node, 'img');
		const media = image ?? (node.name === 'iframe' || node.name === 'video' ? node : null);
		if (!media && node.name !== 'figure') return null;
		const styleHeight = this._parseCssLengthPx(media?.getAttribute('style') ?? node.getAttribute('style'), 'height');
		if (styleHeight !== null) return Math.max(48, styleHeight + 24);
		const attrHeight = this._parseNumericAttribute(media?.getAttribute('height') ?? node.getAttribute('height'));
		if (attrHeight !== null) return Math.max(48, attrHeight + 24);
		const width = this._parseCssLengthPx(media?.getAttribute('style') ?? node.getAttribute('style'), 'width')
			?? this._parseNumericAttribute(media?.getAttribute('width') ?? node.getAttribute('width'))
			?? Math.min(640, this._virtualBlockWidth(domRoot));
		return Math.max(180, Math.min(720, width * 0.625 + 32));
	}

	private _firstViewElement(node: ViewElement, name: string): ViewElement | null {
		for (const child of node.getChildren()) {
			if (!(child instanceof ViewElement)) continue;
			if (child.name === name) return child;
			const nested = this._firstViewElement(child, name);
			if (nested) return nested;
		}
		return null;
	}

	private _parseCssLengthPx(style: string | undefined, property: string): number | null {
		if (!style) return null;
		const match = style.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, 'i'));
		if (!match) return null;
		return this._parseCssSize(match[1]!);
	}

	private _parseNumericAttribute(value: string | undefined): number | null {
		if (!value) return null;
		return this._parseCssSize(value);
	}

	private _parseCssSize(value: string): number | null {
		const trimmed = value.trim();
		const match = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)(px)?$/i);
		if (!match) return null;
		const parsed = Number(match[1]);
		return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
	}

	private _openVirtualFindPanel(): void {
		if (!this._domRoot) return;
		const doc = this._domRoot.ownerDocument;
		this._ensureVirtualFindStyles(doc);
		if (!this._virtualFindPanel) {
			const panel = doc.createElement('div');
			panel.className = 'editor-clone-virtual-find';
			panel.setAttribute('data-editor-clone-virtual-find', 'true');

			const input = doc.createElement('input');
			input.type = 'search';
			input.placeholder = 'Find in document';
			input.setAttribute('aria-label', 'Find in virtualized editor');
			input.setAttribute('data-editor-clone-virtual-find-input', 'true');

			const prev = doc.createElement('button');
			prev.type = 'button';
			prev.textContent = '‹';
			prev.setAttribute('aria-label', 'Previous match');
			const next = doc.createElement('button');
			next.type = 'button';
			next.textContent = '›';
			next.setAttribute('aria-label', 'Next match');
			const close = doc.createElement('button');
			close.type = 'button';
			close.textContent = '×';
			close.setAttribute('aria-label', 'Close find');
			const status = doc.createElement('span');
			status.setAttribute('data-editor-clone-virtual-find-status', 'true');

			input.addEventListener('input', () => {
				this._runVirtualFind(input.value, 'next', true);
			});
			input.addEventListener('keydown', event => {
				if (event.key === 'Escape') {
					event.preventDefault();
					this._closeVirtualFindPanel();
					this._domRoot?.focus({ preventScroll: true });
					return;
				}
				if (event.key === 'Enter') {
					event.preventDefault();
					this._runVirtualFind(input.value, event.shiftKey ? 'previous' : 'next');
				}
			});
			prev.addEventListener('click', () => this._runVirtualFind(input.value, 'previous'));
			next.addEventListener('click', () => this._runVirtualFind(input.value, 'next'));
			close.addEventListener('click', () => {
				this._closeVirtualFindPanel();
				this._domRoot?.focus({ preventScroll: true });
			});

			panel.append(input, prev, next, status, close);
			doc.body.appendChild(panel);
			this._virtualFindPanel = panel;
			this._virtualFindInput = input;
			this._virtualFindStatus = status;
		}
		this._virtualFindPanel.hidden = false;
		this._virtualFindInput?.focus();
		this._virtualFindInput?.select();
	}

	private _closeVirtualFindPanel(): void {
		this._virtualFindPanel?.remove();
		this._virtualFindPanel = null;
		this._virtualFindInput = null;
		this._virtualFindStatus = null;
		this._virtualFindQuery = '';
		this._virtualFindMatches = [];
		this._virtualFindMatchIndex = -1;
		this._virtualFindActiveMatch = null;
		if (this._domRoot) {
			for (const hit of Array.from(this._domRoot.querySelectorAll('[data-editor-clone-virtual-find-hit]'))) {
				hit.removeAttribute('data-editor-clone-virtual-find-hit');
				hit.removeAttribute('data-editor-clone-virtual-find-text');
			}
		}
	}

	private _ensureVirtualFindStyles(doc: globalThis.Document): void {
		if (doc.getElementById(VIRTUAL_FIND_STYLE_ID)) return;
		const style = doc.createElement('style');
		style.id = VIRTUAL_FIND_STYLE_ID;
		style.textContent = `
.editor-clone-virtual-find{position:fixed;top:12px;right:12px;z-index:2147483647;display:flex;align-items:center;gap:4px;padding:6px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;box-shadow:0 8px 24px rgba(15,23,42,.18);font:13px system-ui,sans-serif}
.editor-clone-virtual-find input{width:220px;height:28px;border:1px solid #cbd5e1;border-radius:6px;padding:0 8px;font:inherit}
.editor-clone-virtual-find button{height:28px;min-width:28px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;color:#0f172a;font:inherit}
.editor-clone-virtual-find [data-editor-clone-virtual-find-status]{min-width:52px;color:#64748b;text-align:center}
[data-editor-clone-virtual-find-hit="true"]{outline:2px solid #7c3aed!important;background:rgba(124,58,237,.08)!important}
`;
		doc.head.appendChild(style);
	}

	private _runVirtualFind(query: string, direction: VirtualFindDirection, restart = false): void {
		if (!this._domRoot) return;
		const rootEl = this.viewDocument.getRoot('main') as EditableElement | undefined;
		if (!rootEl) return;
		const normalized = query.trim();
		if (!normalized) {
			this._virtualFindQuery = '';
			this._virtualFindMatches = [];
			this._virtualFindMatchIndex = -1;
			this._virtualFindActiveMatch = null;
			this._setVirtualFindStatus('');
			this.render();
			return;
		}

		if (restart || normalized !== this._virtualFindQuery) {
			this._virtualFindQuery = normalized;
			this._virtualFindMatches = this._collectVirtualFindMatches(rootEl, normalized);
			this._virtualFindMatchIndex = -1;
		}

		if (this._virtualFindMatches.length === 0) {
			this._virtualFindActiveMatch = null;
			this._setVirtualFindStatus('0/0');
			this.render();
			return;
		}

		const count = this._virtualFindMatches.length;
		if (direction === 'previous') {
			this._virtualFindMatchIndex = this._virtualFindMatchIndex <= 0 ? count - 1 : this._virtualFindMatchIndex - 1;
		} else {
			this._virtualFindMatchIndex = this._virtualFindMatchIndex >= count - 1 ? 0 : this._virtualFindMatchIndex + 1;
		}
		const match = this._virtualFindMatches[this._virtualFindMatchIndex]!;
		this._activateVirtualFindMatch(match);
		this._setVirtualFindStatus(`${this._virtualFindMatchIndex + 1}/${count}`);
	}

	private _collectVirtualFindMatches(rootEl: EditableElement, query: string): VirtualFindMatch[] {
		const matches: VirtualFindMatch[] = [];
		const needle = query.toLocaleLowerCase();
		const blocks = [...rootEl.getChildren()];
		for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
			const segments: VirtualTextSegment[] = [];
			this._collectVirtualTextSegments(blocks[blockIndex]!, segments, 0);
			if (segments.length === 0) continue;
			const text = segments.map(segment => segment.node.data).join('');
			const haystack = text.toLocaleLowerCase();
			let from = 0;
			while (from <= haystack.length) {
				const hit = haystack.indexOf(needle, from);
				if (hit === -1) break;
				const start = this._locateVirtualTextPoint(segments, hit, 'start');
				const end = this._locateVirtualTextPoint(segments, hit + query.length, 'end');
				if (start && end) {
					matches.push({ blockIndex, start, end, text: text.slice(hit, hit + query.length) });
				}
				from = hit + Math.max(1, query.length);
			}
		}
		return matches;
	}

	private _collectVirtualTextSegments(node: ViewNode, out: VirtualTextSegment[], start: number): number {
		if (node instanceof ViewText) {
			const end = start + node.data.length;
			out.push({ node, start, end });
			return end;
		}
		if (!(node instanceof ViewElement)) return start;
		let offset = start;
		for (const child of node.getChildren()) {
			offset = this._collectVirtualTextSegments(child, out, offset);
		}
		return offset;
	}

	private _locateVirtualTextPoint(
		segments: VirtualTextSegment[],
		offset: number,
		bias: 'start' | 'end',
	): VirtualTextPoint | null {
		for (const segment of segments) {
			const atStartBoundary = bias === 'start' && offset === segment.start;
			const inside = offset > segment.start && offset < segment.end;
			const atEndBoundary = bias === 'end' && offset === segment.end;
			if (atStartBoundary || inside || atEndBoundary) {
				return { node: segment.node, offset: clamp(offset - segment.start, 0, segment.node.data.length) };
			}
		}
		const last = segments[segments.length - 1];
		if (!last) return null;
		return { node: last.node, offset: last.node.data.length };
	}

	private _activateVirtualFindMatch(match: VirtualFindMatch): void {
		this._virtualFindActiveMatch = match;
		this._virtualRevealIndex = match.blockIndex;
		this.render();
		this._virtualRevealIndex = null;
		this._scrollVirtualFindMatchIntoView(match);
	}

	private _scrollVirtualFindMatchIntoView(match: VirtualFindMatch): void {
		const rootEl = this.viewDocument.getRoot('main') as EditableElement | undefined;
		const block = rootEl?.getChild(match.blockIndex);
		const domNode = block ? this._existingDomFor(block) : null;
		if (domNode && domNode.nodeType === 1) {
			(domNode as HTMLElement).scrollIntoView({ block: 'center', inline: 'nearest' });
		}
	}

	private _syncVirtualFindHighlight(
		rootEl: EditableElement,
		desiredDomNodes: Map<ViewNode, globalThis.Node>,
	): void {
		const domEl = rootEl._domElement;
		if (!domEl) return;
		this._ensureVirtualFindStyles(domEl.ownerDocument);
		for (const hit of Array.from(domEl.querySelectorAll('[data-editor-clone-virtual-find-hit]'))) {
			hit.removeAttribute('data-editor-clone-virtual-find-hit');
			hit.removeAttribute('data-editor-clone-virtual-find-text');
		}
		const match = this._virtualFindActiveMatch;
		if (!match) return;
		const block = rootEl.getChild(match.blockIndex);
		if (!block) return;
		const domNode = desiredDomNodes.get(block) ?? this._existingDomFor(block);
		if (domNode && domNode.nodeType === 1) {
			const element = domNode as HTMLElement;
			element.setAttribute('data-editor-clone-virtual-find-hit', 'true');
			element.setAttribute('data-editor-clone-virtual-find-text', match.text);
		}
	}

	private _setVirtualFindStatus(value: string): void {
		if (this._virtualFindStatus) this._virtualFindStatus.textContent = value;
	}

	/**
	 * If `viewChild` is a fresh `ViewText` and the DOM child at `index` is a
	 * Text node not already owned by another view text, mutate its `.data`
	 * in place and bind it. Returns the reused DOM node or `null`.
	 *
	 * Without this, every keystroke that hits `_insertExtendText` (remove+
	 * insert in the model) replaces the DOM Text node, fragmenting the run
	 * and triggering visible caret jumps in Blink/WebKit.
	 */
	private _tryReuseDomTextSlot(
		parentDom: globalThis.Element,
		index: number,
		viewChild: ViewNode,
	): globalThis.Text | null {
		if (!(viewChild instanceof ViewText)) return null;
		if (viewChild._domText) return null;
		const domChild = parentDom.childNodes.item(index);
		if (!domChild || domChild.nodeType !== 3) return null;
		// Don't steal a DOM Text that another live ViewText still owns —
		// the next pass will reattach it at its real position.
		for (const sibling of viewChild.parent?.getChildren() ?? []) {
			if (sibling === viewChild) continue;
			if (sibling instanceof ViewText && sibling._domText === domChild) {
				return null;
			}
		}
		const domText = domChild as globalThis.Text;
		if (domText.data !== viewChild.data) {
			const caretOffset = this._viewCaretCharOffset();
			domText.data = viewChild.data;
			if (caretOffset != null && this._domRoot) {
				restoreDomCaretAtCharOffset(this._domRoot, caretOffset);
			}
		}
		viewChild._domText = domText;
		return domText;
	}
}

function domCharOffsetAtPoint(root: HTMLElement, node: globalThis.Node, offset: number): number | null {
	try {
		const range = root.ownerDocument.createRange();
		range.setStart(root, 0);
		range.setEnd(node, offset);
		return range.toString().length;
	} catch {
		return null;
	}
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function tokenizeClassName(value: string): string[] {
	return value
		.split(/\s+/)
		.map(token => token.trim())
		.filter(Boolean);
}

function renderTextForDomWhitespace(
	text: string,
	previousCollapsibleSpace: boolean,
): { text: string; previousCollapsibleSpace: boolean } {
	let rendered = '';
	let previous = previousCollapsibleSpace;

	for (const char of text) {
		if (char === ' ') {
			rendered += previous ? '\u00A0' : ' ';
			previous = true;
			continue;
		}

		if (char === '\u00A0') {
			rendered += '\u00A0';
			previous = false;
			continue;
		}

		rendered += char;
		previous = false;
	}

	return { text: rendered, previousCollapsibleSpace: previous };
}
