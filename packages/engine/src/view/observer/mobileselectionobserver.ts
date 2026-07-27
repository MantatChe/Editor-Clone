// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type ViewDocument from '../document.js';

/**
 * Specialised selection observer for mobile browsers.
 *
 * - **iOS Safari**: debounces `selectionchange` events using
 *   `requestAnimationFrame` to avoid thrashing during scroll/zoom gestures.
 * - **Android**: also benefits from rAF-batching while composing.
 */
export default class MobileSelectionObserver extends Observer {
	private _domRoot: HTMLElement | null = null;
	private _rafId: number | null = null;
	private _onSelectionChange: (() => void) | null = null;
	private _pending = false;

	constructor(viewDocument: ViewDocument) {
		super(viewDocument);
		this.delegateEvents(['selectionchange']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onSelectionChange = () => {
			if (!this.isEnabled) return;
			if (this._pending) return;
			this._pending = true;
			this._rafId = requestAnimationFrame(() => {
				this._pending = false;
				this._rafId = null;
				if (!this.isEnabled) return;
				// M3: suppress during IME composition. Full iOS magnifier
				// normalization (selectionstart, anchor/focus mapping) is TODO.
				if (this.viewDocument.isComposing) return;
				this.fire('selectionchange');
			});
		};
		document.addEventListener('selectionchange', this._onSelectionChange);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._rafId !== null) {
			cancelAnimationFrame(this._rafId);
			this._rafId = null;
		}
		if (this._onSelectionChange) {
			document.removeEventListener('selectionchange', this._onSelectionChange);
		}
		this._domRoot = null;
		this._onSelectionChange = null;
	}
}
