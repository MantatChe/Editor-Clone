// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import ViewSelection from './selection.js';
import type ViewPosition from './position.js';

/**
 * Observable wrapper around {@link ViewSelection} so other layers (controllers,
 * plugins) can react to selection changes without polling.
 */
export default class ViewDocumentSelection extends Observable {
	private readonly _selection = new ViewSelection();

	getSelection(): ViewSelection {
		return this._selection;
	}

	get anchor(): ViewPosition | null {
		return this._selection.anchor;
	}

	get focus(): ViewPosition | null {
		return this._selection.focus;
	}

	get isBackward(): boolean {
		return this._selection.isBackward;
	}

	get isCollapsed(): boolean {
		return this._selection.isCollapsed;
	}

	/**
	 * @internal Called by SelectionObserver when the DOM selection changes.
	 */
	_setSelection(selection: ViewSelection): void {
		const anchor = selection.anchor;
		const focus = selection.focus;
		const isBackward = selection.isBackward;
		this._selection._setTo(anchor, focus, isBackward);
		this.fire('change:selection', this._selection);
	}
}
