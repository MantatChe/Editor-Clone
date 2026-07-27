// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { readContentMinimapSettings } from './minimapconfig.js';
import { computeMinimapMetrics, type MinimapMetrics } from './minimaplayout.js';

/** Tracks minimap visibility, preview metrics, and scroll synchronization. */
export default class ContentMinimapController {
	private _isVisible = false;
	private _started = false;
	private _layoutFrame = 0;
	private _lastMetrics: MinimapMetrics | null = null;
	private readonly _layoutListeners = new Set<(metrics: MinimapMetrics | null) => void>();
	private readonly _visibilityListeners = new Set<(visible: boolean) => void>();
	private _scrollTarget: HTMLElement | null = null;
	private _onScroll: (() => void) | null = null;

	constructor(private readonly _editor: Editor) {}

	get isVisible(): boolean {
		return this._isVisible;
	}

	get lastMetrics(): MinimapMetrics | null {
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
		for (const listener of this._visibilityListeners) listener(this._isVisible);
		if (this._isVisible) {
			this._bindScrollListener();
			this.scheduleLayoutRefresh();
		} else {
			this._unbindScrollListener();
			this._lastMetrics = null;
			this._notifyLayout();
		}
	}

	scheduleLayoutRefresh(): void {
		if (!this._isVisible) return;
		if (this._layoutFrame) cancelAnimationFrame(this._layoutFrame);
		this._layoutFrame = requestAnimationFrame(() => {
			this._layoutFrame = 0;
			this.refreshLayout();
		});
	}

	refreshLayout(): MinimapMetrics | null {
		if (!this._isVisible) {
			this._lastMetrics = null;
			this._notifyLayout();
			return null;
		}
		const editable = this._resolveEditableElement();
		if (!editable) {
			this._lastMetrics = null;
			this._notifyLayout();
			return null;
		}
		const settings = readContentMinimapSettings(this._editor);
		this._lastMetrics = computeMinimapMetrics(
			editable.scrollHeight,
			editable.scrollTop,
			editable.clientHeight,
			editable.clientWidth,
			settings.panelWidth,
		);
		this._notifyLayout();
		return this._lastMetrics;
	}

	scrollToPosition(scrollTop: number): void {
		const editable = this._resolveEditableElement();
		if (!editable) return;
		editable.scrollTop = scrollTop;
		this.scheduleLayoutRefresh();
	}

	onLayoutChange(callback: (metrics: MinimapMetrics | null) => void): () => void {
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

	private _bindScrollListener(): void {
		const editable = this._resolveEditableElement();
		if (!editable || this._scrollTarget === editable) return;
		this._unbindScrollListener();
		this._scrollTarget = editable;
		this._onScroll = () => this.scheduleLayoutRefresh();
		editable.addEventListener('scroll', this._onScroll, { passive: true });
	}

	private _unbindScrollListener(): void {
		if (this._scrollTarget && this._onScroll) {
			this._scrollTarget.removeEventListener('scroll', this._onScroll);
		}
		this._scrollTarget = null;
		this._onScroll = null;
	}

	private _resolveEditableElement(): HTMLElement | null {
		const ui = (this._editor as { ui?: { view?: { editableView?: { element?: HTMLElement | null } } } }).ui;
		return ui?.view?.editableView?.element ?? null;
	}

	private _notifyLayout(): void {
		for (const listener of this._layoutListeners) {
			listener(this._lastMetrics);
		}
	}

	destroy(): void {
		if (this._layoutFrame) cancelAnimationFrame(this._layoutFrame);
		this._unbindScrollListener();
		if (this._isVisible) this.setVisible(false);
		this._layoutListeners.clear();
		this._visibilityListeners.clear();
	}
}
