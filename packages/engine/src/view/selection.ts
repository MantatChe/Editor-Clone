// SPDX-License-Identifier: MIT

import ViewPosition from './position.js';
import ViewRange from './range.js';

/**
 * View-level selection, analogous to model `Selection` but backed by view
 * positions. The renderer updates this from the native DOM selection.
 */
export default class ViewSelection {
	private _anchor: ViewPosition | null = null;
	private _focus: ViewPosition | null = null;
	private _isBackward = false;

	get anchor(): ViewPosition | null {
		return this._anchor;
	}

	get focus(): ViewPosition | null {
		return this._focus;
	}

	get isBackward(): boolean {
		return this._isBackward;
	}

	get isCollapsed(): boolean {
		return this._anchor != null && this._focus != null && this._anchor.isEqual(this._focus);
	}

	getFirstPosition(): ViewPosition | null {
		if (!this._anchor || !this._focus) return null;
		if (this._isBackward) return this._focus;
		return this._anchor;
	}

	getLastPosition(): ViewPosition | null {
		if (!this._anchor || !this._focus) return null;
		if (this._isBackward) return this._anchor;
		return this._focus;
	}

	getFirstRange(): ViewRange | null {
		const first = this.getFirstPosition();
		const last = this.getLastPosition();
		if (!first || !last) return null;
		return new ViewRange(first, last);
	}

	/**
	 * Set the selection from DOM selection endpoints. Called by
	 * {@link SelectionObserver} after mapping DOM nodes back to view nodes.
	 */
	_setTo(anchor: ViewPosition | null, focus: ViewPosition | null, isBackward = false): void {
		this._anchor = anchor;
		this._focus = focus;
		this._isBackward = isBackward;
	}
}
