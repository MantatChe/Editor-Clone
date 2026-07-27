// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { PAGINATION_ROOT_CLASS } from './constants.js';
import { readPaginationSettings } from './paginationconfig.js';
import { buildOverlayMetrics, buildContentAwareOverlayMetrics, type PaginationOverlayMetrics } from './paginationlayout.js';

/** Tracks pagination overlay visibility and layout refresh scheduling. */
export default class PaginationController {
	private _isVisible = false;
	private _started = false;
	private _layoutFrame = 0;
	private _lastMetrics: PaginationOverlayMetrics | null = null;
	private readonly _layoutListeners = new Set<(metrics: PaginationOverlayMetrics | null) => void>();
	private readonly _visibilityListeners = new Set<(visible: boolean) => void>();

	constructor(private readonly _editor: Editor) {}

	get isVisible(): boolean {
		return this._isVisible;
	}

	get lastMetrics(): PaginationOverlayMetrics | null {
		return this._lastMetrics;
	}

	start(): void {
		if (this._started) return;
		this._started = true;
		this._editor.model.on('change:data', () => {
			if (this._isVisible) this.scheduleLayoutRefresh();
		});
	}

	toggle(): void {
		this.setVisible(!this._isVisible);
	}

	setVisible(isVisible: boolean): void {
		if (this._isVisible === isVisible) return;
		this._isVisible = isVisible;
		this._syncRootClass(isVisible);
		for (const listener of this._visibilityListeners) listener(this._isVisible);
		if (this._isVisible) this.scheduleLayoutRefresh();
	}

	scheduleLayoutRefresh(): void {
		if (!this._isVisible) return;
		if (this._layoutFrame) cancelAnimationFrame(this._layoutFrame);
		this._layoutFrame = requestAnimationFrame(() => {
			this._layoutFrame = 0;
			this.refreshLayout();
		});
	}

	refreshLayout(contentHeight?: number): PaginationOverlayMetrics | null {
		if (!this._isVisible) {
			this._lastMetrics = null;
			this._notifyLayout();
			return null;
		}
		const settings = readPaginationSettings(this._editor);
		// Prefer content-aware breaks when we can access the editable DOM.
		const editable = this._resolveEditableElement();
		if (editable && contentHeight === undefined) {
			this._lastMetrics = buildContentAwareOverlayMetrics(editable, settings);
		} else {
			const height = contentHeight ?? this._measureContentHeight();
			this._lastMetrics = buildOverlayMetrics(height, settings);
		}
		this._notifyLayout();
		return this._lastMetrics;
	}

	onLayoutChange(callback: (metrics: PaginationOverlayMetrics | null) => void): () => void {
		this._layoutListeners.add(callback);
		return () => {
			this._layoutListeners.delete(callback);
		};
	}

	onVisibilityChange(callback: (visible: boolean) => void): () => void {
		this._visibilityListeners.add(callback);
		return () => {
			this._visibilityListeners.delete(callback);
		};
	}

	private _measureContentHeight(): number {
		const editable = this._resolveEditableElement();
		return editable?.scrollHeight ?? 0;
	}

	private _resolveEditableElement(): HTMLElement | null {
		const ui = (this._editor as { ui?: { view?: { editableView?: { element?: HTMLElement | null } } } }).ui;
		return ui?.view?.editableView?.element ?? null;
	}

	private _syncRootClass(isVisible: boolean): void {
		const viewDocument = this._editor.editing.view;
		viewDocument.change(writer => {
			const root = viewDocument.getRoot('main');
			if (!root) return;
			const current = root.getAttribute('class') ?? '';
			const classes = new Set(current.split(/\s+/).filter(Boolean));
			if (isVisible) classes.add(PAGINATION_ROOT_CLASS);
			else classes.delete(PAGINATION_ROOT_CLASS);
			const next = [...classes].join(' ');
			if (next) writer.setAttribute(root, 'class', next);
			else writer.removeAttribute(root, 'class');
		});

		const editable = this._resolveEditableElement();
		editable?.classList.toggle(PAGINATION_ROOT_CLASS, isVisible);
	}

	private _notifyLayout(): void {
		for (const listener of this._layoutListeners) {
			listener(this._lastMetrics);
		}
	}

	destroy(): void {
		if (this._layoutFrame) cancelAnimationFrame(this._layoutFrame);
		if (this._isVisible) this.setVisible(false);
		this._layoutListeners.clear();
		this._visibilityListeners.clear();
	}
}
