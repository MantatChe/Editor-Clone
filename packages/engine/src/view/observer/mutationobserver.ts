// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type ViewDocument from '../document.js';

/**
 * Watches the editable DOM root for stray mutations that the engine did not
 * initiate (e.g. browser extensions, user scripts, or native browser
 * behaviours like spell-check underline insertions).
 *
 * Engine-driven mutations should be wrapped with {@link MutationObserver.flush}
 * so the corresponding records are silently discarded.
 *
 * @see https://dom.spec.whatwg.org/#interface-mutationobserver
 */
export default class MutationObserver extends Observer {
	private _domRoot: HTMLElement | null = null;
	private _nativeObserver: globalThis.MutationObserver | null = null;

	constructor(viewDocument: ViewDocument) {
		super(viewDocument);
		this.delegateEvents(['mutation']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		if (typeof globalThis.MutationObserver === 'undefined') {
			super.observe(domRoot);
			return;
		}

		this._nativeObserver = new globalThis.MutationObserver(mutations => {
			if (!this.isEnabled) return;
			for (const mutation of mutations) {
				this.fire('mutation', mutation);
			}
		});

		this._nativeObserver.observe(domRoot, {
			childList: true,
			attributes: true,
			characterData: true,
			subtree: true,
		});
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._nativeObserver) {
			this._nativeObserver.disconnect();
			this._nativeObserver = null;
		}
		this._domRoot = null;
	}

	/**
	 * Drop pending records without firing them. Use this around engine-driven
	 * DOM updates to avoid false-positive `mutation` events.
	 */
	flush(): void {
		if (this._nativeObserver) {
			this._nativeObserver.takeRecords();
		}
	}
}
