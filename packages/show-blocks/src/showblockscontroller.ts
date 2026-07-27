// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { resolveClassicEditableHost } from './classiceditablehost.js';
import { SHOW_BLOCKS_ROOT_CLASS } from './constants.js';

/** Tracks show-blocks visibility and applies the editing root class. */
export default class ShowBlocksController {
	private _isVisible = false;

	constructor(private readonly _editor: Editor) {}

	get isVisible(): boolean {
		return this._isVisible;
	}

	toggle(): void {
		this.setVisible(!this._isVisible);
	}

	setVisible(isVisible: boolean): void {
		if (this._isVisible === isVisible) return;
		this._isVisible = isVisible;
		this._syncRootClass();
	}

	private _syncRootClass(): void {
		const viewDocument = this._editor.editing.view;
		viewDocument.change(writer => {
			const root = viewDocument.getRoot('main');
			if (!root) return;
			const current = root.getAttribute('class') ?? '';
			const classes = new Set(current.split(/\s+/).filter(Boolean));
			if (this._isVisible) classes.add(SHOW_BLOCKS_ROOT_CLASS);
			else classes.delete(SHOW_BLOCKS_ROOT_CLASS);
			const next = [...classes].join(' ');
			if (next) writer.setAttribute(root, 'class', next);
			else writer.removeAttribute(root, 'class');
		});

		const host = resolveClassicEditableHost(this._editor);
		host?.editableElement.classList.toggle(SHOW_BLOCKS_ROOT_CLASS, this._isVisible);
	}

	destroy(): void {
		if (this._isVisible) this.setVisible(false);
	}
}
