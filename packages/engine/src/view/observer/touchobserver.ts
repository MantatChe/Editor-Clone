// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type ViewDocument from '../document.js';

/**
 * Observes touch events (`touchstart`, `touchmove`, `touchend`) and pointer
 * events on the editable DOM root. Essential for mobile editing support.
 */
export default class TouchObserver extends Observer {
	private _domRoot: HTMLElement | null = null;
	private _onTouchStart: ((event: Event) => void) | null = null;
	private _onTouchMove: ((event: Event) => void) | null = null;
	private _onTouchEnd: ((event: Event) => void) | null = null;
	private _onTouchCancel: ((event: Event) => void) | null = null;
	private _onPointerDown: ((event: Event) => void) | null = null;
	private _onPointerMove: ((event: Event) => void) | null = null;
	private _onPointerUp: ((event: Event) => void) | null = null;

	constructor(viewDocument: ViewDocument) {
		super(viewDocument);
		this.delegateEvents([
			'touchstart',
			'touchmove',
			'touchend',
			'touchcancel',
			'pointerdown',
			'pointermove',
			'pointerup',
		]);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onTouchStart = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('touchstart', event);
		};
		this._onTouchMove = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('touchmove', event);
		};
		this._onTouchEnd = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('touchend', event);
		};
		this._onTouchCancel = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('touchcancel', event);
		};
		this._onPointerDown = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('pointerdown', event);
		};
		this._onPointerMove = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('pointermove', event);
		};
		this._onPointerUp = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('pointerup', event);
		};
		domRoot.addEventListener('touchstart', this._onTouchStart, { passive: false });
		domRoot.addEventListener('touchmove', this._onTouchMove, { passive: false });
		domRoot.addEventListener('touchend', this._onTouchEnd);
		domRoot.addEventListener('touchcancel', this._onTouchCancel);
		domRoot.addEventListener('pointerdown', this._onPointerDown);
		domRoot.addEventListener('pointermove', this._onPointerMove);
		domRoot.addEventListener('pointerup', this._onPointerUp);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._domRoot) {
			if (this._onTouchStart) this._domRoot.removeEventListener('touchstart', this._onTouchStart);
			if (this._onTouchMove) this._domRoot.removeEventListener('touchmove', this._onTouchMove);
			if (this._onTouchEnd) this._domRoot.removeEventListener('touchend', this._onTouchEnd);
			if (this._onTouchCancel) this._domRoot.removeEventListener('touchcancel', this._onTouchCancel);
			if (this._onPointerDown) this._domRoot.removeEventListener('pointerdown', this._onPointerDown);
			if (this._onPointerMove) this._domRoot.removeEventListener('pointermove', this._onPointerMove);
			if (this._onPointerUp) this._domRoot.removeEventListener('pointerup', this._onPointerUp);
		}
		this._domRoot = null;
	}
}
