// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { collectOutlineEntries, type OutlineEntry } from './outlineentries.js';
import { scrollModelElementIntoView } from './outlinenavigation.js';

/**
 * Manages the reactive outline data model and sidebar visibility. Listens to
 * document changes and recomputes the heading list, notifying subscribers.
 */
export default class DocumentOutlineController {
	private _entries: OutlineEntry[] = [];
	private _isVisible = false;
	private readonly _listeners = new Set<(entries: OutlineEntry[]) => void>();
	private readonly _visibilityListeners = new Set<(visible: boolean) => void>();
	private readonly _editor: Editor;
	private _started = false;

	constructor(editor: Editor) {
		this._editor = editor;
	}

	get entries(): readonly OutlineEntry[] {
		return this._entries;
	}

	get isVisible(): boolean {
		return this._isVisible;
	}

	start(): void {
		if (this._started) return;
		this._started = true;
		this._refresh();
		this._editor.model.on('change:data', () => {
			this._refresh();
		});
	}

	toggle(): void {
		this.setVisible(!this._isVisible);
	}

	setVisible(visible: boolean): void {
		if (this._isVisible === visible) return;
		if (visible) this._refresh();
		this._isVisible = visible;
		for (const listener of this._visibilityListeners) {
			listener(this._isVisible);
		}
	}

	onUpdate(callback: (entries: OutlineEntry[]) => void): () => void {
		this._listeners.add(callback);
		return () => {
			this._listeners.delete(callback);
		};
	}

	onVisibilityChange(callback: (visible: boolean) => void): () => void {
		this._visibilityListeners.add(callback);
		return () => {
			this._visibilityListeners.delete(callback);
		};
	}

	/** Scroll the editing view to the given heading element. */
	scrollToHeading(element: model.Element): void {
		scrollModelElementIntoView(this._editor, element);
	}

	private _refresh(): void {
		const root = this._editor.model.getRoot('main');
		if (!root) {
			this._entries = [];
		} else {
			this._entries = collectOutlineEntries(root, {
				includeEmptyHeadings: this._editor.config.get('documentOutline.showEmptyHeadings') === true,
			});
		}
		for (const listener of this._listeners) {
			listener(this._entries);
		}
	}

	destroy(): void {
		this._listeners.clear();
		this._visibilityListeners.clear();
	}
}
