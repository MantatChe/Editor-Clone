// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type ViewDocument from '../document.js';

const SELECTION_NAVIGATION_KEYS = new Set([
	'ArrowLeft',
	'ArrowRight',
	'ArrowUp',
	'ArrowDown',
	'Home',
	'End',
	'PageUp',
	'PageDown',
]);

/**
 * Observes `keydown` and `keyup` events on the editable DOM root and
 * re-fires them as view-level events.
 */
export default class KeyObserver extends Observer {
	private _domRoot: HTMLElement | null = null;
	private _onKeyDown: ((event: Event) => void) | null = null;
	private _onKeyPress: ((event: Event) => void) | null = null;
	private _onKeyUp: ((event: Event) => void) | null = null;

	constructor(viewDocument: ViewDocument) {
		super(viewDocument);
		this.delegateEvents(['keydown', 'keypress', 'keyup']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onKeyDown = (event: Event) => {
			if (!this.isEnabled) return;
			const key = (event as KeyboardEvent).key;
			if (SELECTION_NAVIGATION_KEYS.has(key)) {
				this.viewDocument._setUserInitiatedSelection(true);
			}
			this.fire('keydown', event);
			this._dispatchSyntheticEnterKeypressIfNeeded(event as KeyboardEvent);
		};
		this._onKeyPress = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('keypress', event);
		};
		this._onKeyUp = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('keyup', event);
		};
		domRoot.addEventListener('keydown', this._onKeyDown);
		domRoot.addEventListener('keypress', this._onKeyPress);
		domRoot.addEventListener('keyup', this._onKeyUp);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._domRoot) {
			if (this._onKeyDown) this._domRoot.removeEventListener('keydown', this._onKeyDown);
			if (this._onKeyPress) this._domRoot.removeEventListener('keypress', this._onKeyPress);
			if (this._onKeyUp) this._domRoot.removeEventListener('keyup', this._onKeyUp);
		}
		this._domRoot = null;
		this._onKeyDown = null;
		this._onKeyPress = null;
		this._onKeyUp = null;
	}

	private _dispatchSyntheticEnterKeypressIfNeeded(event: KeyboardEvent): void {
		if (event.key !== 'Enter') return;
		if (!event.defaultPrevented) return;
		const domRoot = this._domRoot;
		if (!domRoot) return;

		queueMicrotask(() => {
			if (!this.isEnabled || this._domRoot !== domRoot) return;
			domRoot.dispatchEvent(
				new KeyboardEvent('keypress', {
					key: event.key,
					code: event.code,
					location: event.location,
					ctrlKey: event.ctrlKey,
					shiftKey: event.shiftKey,
					altKey: event.altKey,
					metaKey: event.metaKey,
					repeat: event.repeat,
					bubbles: true,
					cancelable: true,
					composed: true,
				}),
			);
		});
	}
}
