// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { readMinimapConfig, type MinimapConfig } from './minimapconfig.js';

/**
 * Tag name → minimap rectangle colour.
 *
 * Block elements that are not explicitly mapped fall through to the default
 * grey colour used for paragraphs.
 */
const BLOCK_COLOURS: Record<string, string> = {
	h1: '#4a90d9',
	h2: '#4a90d9',
	h3: '#5b9bd5',
	h4: '#5b9bd5',
	h5: '#6ca6db',
	h6: '#6ca6db',
	p: '#9e9e9e',
	figure: '#66bb6a',
	img: '#66bb6a',
	table: '#ffa726',
	ul: '#26a69a',
	ol: '#26a69a',
	li: '#26a69a',
	blockquote: '#ab47bc',
	pre: '#78909c',
	hr: '#bdbdbd',
};

const DEFAULT_BLOCK_COLOUR = '#9e9e9e';

/**
 * The DOM element type used internally for the editable accessor.
 * Mirrors `PaginationController._resolveEditableElement()`.
 */
interface EditorWithUI {
	ui?: {
		view?: {
			editableView?: {
				element?: HTMLElement | null;
			};
		};
	};
}

/**
 * Describes a single block element measured from the editable DOM.
 */
interface BlockDescriptor {
	readonly top: number;
	readonly height: number;
	readonly colour: string;
}

/**
 * MinimapController owns the data model behind the minimap.
 *
 * It reads the editable element's DOM, measures every top-level block, and
 * produces a list of `BlockDescriptor`s that the view layer renders as
 * coloured rectangles. It also tracks the viewport indicator position.
 *
 * Layout refreshes are debounced via `requestAnimationFrame`.
 */
export default class MinimapController {
	private readonly _editor: Editor;
	private _config: MinimapConfig;
	private _blocks: readonly BlockDescriptor[] = [];
	private _contentHeight = 0;
	private _viewportTop = 0;
	private _viewportHeight = 0;
	private _rafId = 0;
	private _scrollListener: (() => void) | null = null;
	private _started = false;

	private readonly _layoutListeners = new Set<() => void>();

	constructor(editor: Editor) {
		this._editor = editor;
		this._config = readMinimapConfig(editor);
	}

	// ── Public getters ──────────────────────────────────────────────────

	get blocks(): readonly BlockDescriptor[] {
		return this._blocks;
	}

	get contentHeight(): number {
		return this._contentHeight;
	}

	get viewportTop(): number {
		return this._viewportTop;
	}

	get viewportHeight(): number {
		return this._viewportHeight;
	}

	get config(): MinimapConfig {
		return this._config;
	}

	// ── Lifecycle ───────────────────────────────────────────────────────

	start(): void {
		if (this._started) return;
		this._started = true;

		// Re-read config in case it was set after construction.
		this._config = readMinimapConfig(this._editor);

		// Listen for model data changes (debounced).
		this._editor.model.on('change:data', () => {
			this.scheduleRefresh();
		});

		// Bind scroll tracking on the editable's scroll ancestor.
		this._bindScroll();

		// Initial measurement.
		this.scheduleRefresh();
	}

	scheduleRefresh(): void {
		if (this._rafId) cancelAnimationFrame(this._rafId);
		this._rafId = requestAnimationFrame(() => {
			this._rafId = 0;
			this._refresh();
		});
	}

	/**
	 * Register a callback invoked after every layout refresh.
	 * Returns a dispose function.
	 */
	onLayoutChange(callback: () => void): () => void {
		this._layoutListeners.add(callback);
		return () => {
			this._layoutListeners.delete(callback);
		};
	}

	/**
	 * Given a click Y position in minimap-scaled coordinates, scroll the
	 * editable so that the corresponding document position is centred.
	 */
	scrollToScaledY(scaledY: number): void {
		const editable = this._resolveEditableElement();
		if (!editable) return;

		const scrollContainer = this._findScrollContainer(editable);
		if (!scrollContainer) return;

		const scale = this._config.scale;
		const documentY = scaledY / scale;
		const viewportHalf = scrollContainer.clientHeight / 2;
		const targetScroll = Math.max(0, documentY - viewportHalf);

		scrollContainer.scrollTo({ top: targetScroll, behavior: 'smooth' });
	}

	/**
	 * Drag-style scrolling: set the viewport indicator's top in scaled
	 * coordinates and scroll the editable accordingly.
	 */
	scrollByDrag(scaledViewportTop: number): void {
		const editable = this._resolveEditableElement();
		if (!editable) return;

		const scrollContainer = this._findScrollContainer(editable);
		if (!scrollContainer) return;

		const scale = this._config.scale;
		const documentTop = scaledViewportTop / scale;
		scrollContainer.scrollTop = Math.max(0, documentTop);
	}

	destroy(): void {
		if (this._rafId) cancelAnimationFrame(this._rafId);
		if (this._scrollListener) {
			const editable = this._resolveEditableElement();
			if (editable) {
				const container = this._findScrollContainer(editable);
				container?.removeEventListener('scroll', this._scrollListener);
			}
			this._scrollListener = null;
		}
		this._layoutListeners.clear();
		this._blocks = [];
	}

	// ── Private ─────────────────────────────────────────────────────────

	private _refresh(): void {
		const editable = this._resolveEditableElement();
		if (!editable) {
			this._blocks = [];
			this._contentHeight = 0;
			this._notify();
			return;
		}

		const editableRect = editable.getBoundingClientRect();
		const blocks: BlockDescriptor[] = [];

		for (const child of editable.children) {
			const el = child as HTMLElement;
			const rect = el.getBoundingClientRect();
			const tag = el.tagName.toLowerCase();
			blocks.push({
				top: rect.top - editableRect.top + editable.scrollTop,
				height: rect.height,
				colour: BLOCK_COLOURS[tag] ?? DEFAULT_BLOCK_COLOUR,
			});
		}

		this._blocks = blocks;
		this._contentHeight = editable.scrollHeight;
		this._updateViewport(editable);
		this._notify();
	}

	private _updateViewport(editable: HTMLElement): void {
		const scrollContainer = this._findScrollContainer(editable);
		if (!scrollContainer) {
			this._viewportTop = 0;
			this._viewportHeight = this._contentHeight;
			return;
		}
		this._viewportTop = scrollContainer.scrollTop;
		this._viewportHeight = scrollContainer.clientHeight;
	}

	private _bindScroll(): void {
		const editable = this._resolveEditableElement();
		if (!editable) return;

		const container = this._findScrollContainer(editable);
		if (!container) return;

		this._scrollListener = () => {
			this._updateViewport(editable);
			this._notify();
		};
		container.addEventListener('scroll', this._scrollListener, { passive: true });
	}

	private _findScrollContainer(el: HTMLElement): HTMLElement | null {
		let current: HTMLElement | null = el;
		while (current) {
			const overflow = getComputedStyle(current).overflowY;
			if (overflow === 'auto' || overflow === 'scroll') return current;
			current = current.parentElement;
		}
		// Fall back to the element itself if it can scroll.
		if (el.scrollHeight > el.clientHeight) return el;
		return null;
	}

	private _resolveEditableElement(): HTMLElement | null {
		const ui = (this._editor as unknown as EditorWithUI).ui;
		return ui?.view?.editableView?.element ?? null;
	}

	private _notify(): void {
		for (const listener of this._layoutListeners) {
			listener();
		}
	}
}
