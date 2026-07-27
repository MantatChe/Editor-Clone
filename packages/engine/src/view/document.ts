// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import type Observer from './observer.js';
import ViewText from './text.js';
import EditableElement from './editableelement.js';
import type ViewElement from './element.js';
import type ViewNode from './node.js';
import { ViewWriter } from './writer.js';
import ViewDocumentSelection from './documentselection.js';
import type Renderer from './renderer.js';
import type { ScrollToSelectionOptions } from './renderer.js';

/**
 * The view document is the root of the view tree. It owns:
 * - The editable root element (where user content lives)
 * - A set of active observers
 * - Dirty-marking bookkeeping for the renderer
 * - A `change()` API for batching view mutations
 * - The single source of truth for IME composition state (`isComposing`)
 *
 * **Note**: Exported as `ViewDocument` (not `Document`) to avoid collision
 * with the global DOM `Document` type.
 */
export default class ViewDocument extends Emitter {
	readonly roots: Map<string, ViewElement> = new Map();
	readonly selection = new ViewDocumentSelection();
	private readonly _observers: Set<Observer> = new Set();

	/**
	 * Dirty-marking queues consumed by the renderer.
	 *
	 * @internal
	 */
	_dirtyText: Set<ViewText> = new Set();
	/** @internal */
	_dirtyAttributes: Set<ViewNode> = new Set();
	/** @internal */
	_dirtyChildren: Set<ViewNode> = new Set();

	/** @internal */
	_activeWriter: ViewWriter | null = null;
	private _activeCallbackDepth = 0;
	private _isFlushing = false;
	private readonly _enqueued: Array<(w: ViewWriter) => void> = [];
	private _renderer: Renderer | null = null;
	private _renderDeferred = false;
	private _renderDeferScheduled = false;

	/**
	 * Single source of truth for "an IME composition is in progress".
	 *
	 * Written by {@link CompositionObserver} on `compositionstart` /
	 * `compositionend`. Read by:
	 * - {@link Renderer.render} — skips DOM updates while `true`.
	 * - {@link SelectionObserver} — suppresses native→view selection mapping.
	 *
	 * Fires `change:isComposing` on transitions.
	 */
	private _isComposing = false;
	private _isFocused = false;
	/** @internal While true, SelectionObserver ignores native selectionchange. */
	private _isRendererOutput = false;
	/** @internal Pointer/keyboard selection moves may legitimately rewind the caret. */
	private _userInitiatedSelection = false;

	get isComposing(): boolean {
		return this._isComposing;
	}

	get isFocused(): boolean {
		return this._isFocused;
	}

	/** @internal */
	get isRendererOutput(): boolean {
		return this._isRendererOutput;
	}

	/**
	 * @internal Set by CompositionObserver only.
	 */
	_setComposing(value: boolean): void {
		if (this._isComposing === value) return;
		this._isComposing = value;
		this.fire('change:isComposing', value);
	}

	/** @internal */
	_setFocused(value: boolean): void {
		if (this._isFocused === value) return;
		this._isFocused = value;
		this.fire('change:isFocused', value);
	}

	/** @internal Set by Renderer during DOM reconciliation. */
	_setRendererOutput(value: boolean): void {
		this._isRendererOutput = value;
	}

	/** @internal */
	get userInitiatedSelection(): boolean {
		return this._userInitiatedSelection;
	}

	/** @internal */
	_setUserInitiatedSelection(value: boolean): void {
		this._userInitiatedSelection = value;
	}

	/**
	 * Attach a renderer so `change()` can flush automatically. The renderer
	 * is the only legal consumer of `_drainDirty`.
	 */
	attachRenderer(renderer: Renderer): void {
		this._renderer = renderer;
	}

	/**
	 * Detach the active renderer. Passing a renderer makes the operation
	 * conditional, so stale editable teardown cannot accidentally clear a newer
	 * renderer that was attached after a remount.
	 */
	detachRenderer(renderer?: Renderer): void {
		if (!renderer || this._renderer === renderer) {
			this._renderer = null;
		}
	}

	/**
	 * Force a full DOM re-render when a renderer is attached. No-op otherwise.
	 */
	forceRender(): void {
		this._renderer?.forceRender();
	}

	/**
	 * Scrolls the current collapsed selection into the attached editable DOM.
	 */
	scrollToTheSelection(options: ScrollToSelectionOptions = {}): boolean {
		return this._renderer?.scrollToSelection(options) ?? false;
	}

	/** @internal */
	_getRenderer(): Renderer | null {
		return this._renderer;
	}

	/**
	 * @internal Coalesce all synchronous view changes in the current JavaScript
	 * task into one renderer pass. Model `change:data` listeners often update
	 * decorations after the core downcast; on large documents, rendering after
	 * every listener makes typing latency scale with plugin count rather than
	 * with the actual edit.
	 */
	_deferRenderingUntilMicrotask(): void {
		if (this._renderDeferScheduled) return;
		this._renderDeferScheduled = true;
		queueMicrotask(() => {
			this._flushDeferredRender();
		});
	}

	/**
	 * @internal Like {@link _deferRenderingUntilMicrotask}, but waits for the
	 * next macrotask. This is reserved for large-document typing: Chromium may
	 * run microtasks between DOM event listeners, so a microtask render still
	 * lands inside the synchronous `beforeinput` dispatch and inflates keystroke
	 * latency. A next-task render keeps the model current immediately while
	 * letting the browser return from the input event first.
	 */
	_deferRenderingUntilNextTask(): void {
		if (this._renderDeferScheduled) return;
		this._renderDeferScheduled = true;
		setTimeout(() => {
			this._flushDeferredRender();
		}, 0);
	}

	private _flushDeferredRender(): void {
		this._renderDeferScheduled = false;
		if (!this._renderDeferred) return;
		this._renderDeferred = false;
		if (this._renderer && !this._isComposing) {
			this._renderer.render();
		}
	}

	// --- Root management ---

	createRoot(name = 'main'): EditableElement {
		const root = new EditableElement(this, 'div');
		this.roots.set(name, root);
		return root;
	}

	getRoot(name = 'main'): ViewElement | undefined {
		return this.roots.get(name);
	}

	/**
	 * Returns all view roots in their registration order.
	 *
	 * This mirrors the model document API and keeps multi-root integrations
	 * from reaching into the internal roots map.
	 */
	getRoots(): ViewElement[] {
		return [...this.roots.values()];
	}

	/**
	 * Returns the live DOM element currently bound to a view root.
	 *
	 * This mirrors the public editor-test/debugging surface used by integration
	 * probes without exposing the renderer instance itself.
	 */
	getDomRoot(name = 'main'): HTMLElement | null {
		const root = this.roots.get(name);
		if (!root) return null;
		if (root._domElement) return root._domElement;
		if (name === 'main') return this._renderer?._getDomRoot() ?? null;
		return null;
	}

	// --- Observer management ---

	addObserver(observer: Observer): void {
		for (const current of this._observers) {
			if (current.constructor === observer.constructor) {
				if (current !== observer) {
					observer.destroy();
				}
				return;
			}
		}
		this._observers.add(observer);
	}

	removeObserver(observer: Observer): void {
		this._observers.delete(observer);
		observer.destroy();
	}

	getObservers(): IterableIterator<Observer> {
		return this._observers.values();
	}

	/**
	 * Look up an observer instance by its concrete subclass.
	 */
	getObserver<T extends Observer>(ctor: new (...args: never[]) => T): T | undefined {
		for (const obs of this._observers) {
			if (obs instanceof ctor) return obs as T;
		}
		return undefined;
	}

	// --- Dirty marking ---

	/**
	 * Mark a node as needing reconciliation on the next render frame.
	 *
	 * @param type - What part of the node's DOM representation is stale.
	 * @param node - The affected view node.
	 *
	 * @internal
	 */
	_markToSync(type: 'text' | 'attributes' | 'children', node: ViewNode): void {
		switch (type) {
			case 'text':
				if (node instanceof ViewText) this._dirtyText.add(node);
				break;
			case 'attributes':
				this._dirtyAttributes.add(node);
				break;
			case 'children':
				this._dirtyChildren.add(node);
				break;
		}
	}

	/**
	 * @internal Drain and return all dirty markers. Called by the renderer.
	 */
	_drainDirty(): {
		text: ViewText[];
		attributes: ViewNode[];
		children: ViewNode[];
	} {
		const text = [...this._dirtyText];
		const attributes = [...this._dirtyAttributes];
		const children = [...this._dirtyChildren];
		this._dirtyText.clear();
		this._dirtyAttributes.clear();
		this._dirtyChildren.clear();
		return { text, attributes, children };
	}

	// --- Change API ---

	change<T>(callback: (writer: ViewWriter) => T): T {
		if (this._activeWriter) {
			return callback(this._activeWriter);
		}
		const writer = new ViewWriter(this);
		this._activeWriter = writer;
		this._activeCallbackDepth += 1;
		let result: T;
		try {
			result = callback(writer);
		} finally {
			this._activeWriter = null;
			this._activeCallbackDepth -= 1;
		}
		this.fire('change');
		if (this._activeCallbackDepth === 0 && !this._isFlushing) {
			this._isFlushing = true;
			try {
				this._flushEnqueued();
				// Auto-render once after the outermost change() unwinds.
				// Nested change() calls from _flushEnqueued must not render.
				if (this._renderer && !this._isComposing) {
					if (this._renderDeferScheduled) {
						this._renderDeferred = true;
					} else {
						this._renderer.render();
					}
				}
			} finally {
				this._isFlushing = false;
			}
		}
		return result;
	}

	enqueueChange(callback: (writer: ViewWriter) => void): void {
		if (this._activeWriter) {
			this._enqueued.push(callback);
			return;
		}
		this.change(callback);
	}

	private _flushEnqueued(): void {
		while (this._enqueued.length > 0) {
			const cb = this._enqueued.shift()!;
			this.change(cb);
		}
	}
}
