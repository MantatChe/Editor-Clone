// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type ViewDocument from '../document.js';

/**
 * Observes `focus` and `blur` events on the editable DOM root and its
 * descendants.
 */
export default class FocusObserver extends Observer {
	private _domRoot: HTMLElement | null = null;
	private _onFocus: ((event: Event) => void) | null = null;
	private _onBlur: ((event: Event) => void) | null = null;

	constructor(viewDocument: ViewDocument) {
		super(viewDocument);
		this.delegateEvents(['focus', 'blur']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onFocus = (event: Event) => {
			if (!this.isEnabled) return;
			this.viewDocument._setFocused(true);
			this.fire('focus', event);
		};
		this._onBlur = (event: Event) => {
			if (!this.isEnabled) return;
			const relatedTarget = event instanceof FocusEvent ? event.relatedTarget : null;
			if (relatedTarget instanceof Node && this._domRoot?.contains(relatedTarget)) {
				this.fire('blur', event);
				return;
			}
			this.viewDocument._setFocused(false);
			this.fire('blur', event);
		};
		domRoot.addEventListener('focus', this._onFocus, true);
		domRoot.addEventListener('blur', this._onBlur, true);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._domRoot) {
			if (this._onFocus) this._domRoot.removeEventListener('focus', this._onFocus, true);
			if (this._onBlur) this._domRoot.removeEventListener('blur', this._onBlur, true);
		}
		this._domRoot = null;
	}
}
