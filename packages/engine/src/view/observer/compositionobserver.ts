// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type ViewDocument from '../document.js';
import type Renderer from '../renderer.js';

interface ActiveCompositionOwner {
	readonly viewDocument: ViewDocument;
	readonly observer: CompositionObserver;
}

interface SuppressedCompositionCommit {
	readonly viewDocument: ViewDocument;
	readonly data: string;
	readonly time: number;
}

const MISDIRECTED_COMPOSITION_COMMIT_SUPPRESSION_MS = 500;

let activeCompositionOwner: ActiveCompositionOwner | null = null;
let suppressedCompositionCommit: SuppressedCompositionCommit | null = null;

export function shouldSuppressCompositionInputForDocument(viewDocument: ViewDocument, event: Event): boolean {
	const activeOwner = activeCompositionOwner;
	if (activeOwner && activeOwner.viewDocument !== viewDocument && activeOwner.viewDocument.isComposing) {
		return true;
	}

	const suppressed = suppressedCompositionCommit;
	if (!suppressed || suppressed.viewDocument !== viewDocument) return false;
	if (Date.now() - suppressed.time > MISDIRECTED_COMPOSITION_COMMIT_SUPPRESSION_MS) {
		suppressedCompositionCommit = null;
		return false;
	}

	const inputEvent = event as InputEvent;
	if (inputEvent.inputType !== 'insertText' && inputEvent.inputType !== 'insertCompositionText') return false;
	return (inputEvent.data ?? '') === suppressed.data;
}

/**
 * Watches IME composition events (`compositionstart`, `compositionupdate`,
 * `compositionend`) and toggles the `isComposing` flag on the owning
 * {@link ViewDocument}.
 *
 * Other observers and the renderer **read** `viewDocument.isComposing`;
 * this observer is the **only** writer. On `compositionend` the queued
 * dirty markers are flushed through {@link Renderer.render} (the composition
 * guard is cleared first so the queue actually drains).
 *
 * ## Chrome Android defensive open (I6)
 * Some IMEs (e.g. Chrome Android Gboard / SwiftKey in certain flows) emit
 * `compositionupdate` without a prior `compositionstart`. In that case this
 * observer flips `isComposing` to `true` on the first stray `update` so the
 * renderer/selection guards still hold.
 *
 * @see https://w3c.github.io/uievents/#events-compositionevents
 */
export default class CompositionObserver extends Observer {
	private readonly _renderer: Renderer | null;
	private _domRoot: HTMLElement | null = null;
	private _onCompositionStart: ((event: Event) => void) | null = null;
	private _onCompositionUpdate: ((event: Event) => void) | null = null;
	private _onCompositionEnd: ((event: Event) => void) | null = null;
	/**
	 * Did THIS observer flip the composition flag to `true`? Used so that
	 * `stopObserving()` only forces the flag back to `false` when we set it
	 * — avoiding premature mid-composition reset when observers are
	 * hot-swapped (N4 nit).
	 */
	private _ownsComposing = false;

	constructor(viewDocument: ViewDocument, renderer?: Renderer) {
		super(viewDocument);
		this._renderer = renderer ?? null;
		this.delegateEvents(['compositionstart', 'compositionupdate', 'compositionend']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onCompositionStart = (event: Event) => {
			if (!this.isEnabled) return;
			if (this._isMisdirectedCompositionEvent()) return;
			this._setOwnedComposing(true);
			this.fire('compositionstart', event);
		};
		this._onCompositionUpdate = (event: Event) => {
			if (!this.isEnabled) return;
			if (this._isMisdirectedCompositionEvent()) return;
			// Defensive open: Chrome Android may skip the start event.
			if (!this.viewDocument.isComposing) {
				this._setOwnedComposing(true);
			}
			this.fire('compositionupdate', event);
		};
		this._onCompositionEnd = (event: Event) => {
			if (!this.isEnabled) return;
			const activeOwner = activeCompositionOwner;
			if (activeOwner && activeOwner.viewDocument !== this.viewDocument && activeOwner.viewDocument.isComposing) {
				const data = (event as CompositionEvent).data ?? '';
				activeOwner.observer._finishComposition(event);
				if (data) {
					suppressedCompositionCommit = {
						viewDocument: this.viewDocument,
						data,
						time: Date.now(),
					};
				}
				return;
			}
			this._finishComposition(event);
		};
		domRoot.addEventListener('compositionstart', this._onCompositionStart);
		domRoot.addEventListener('compositionupdate', this._onCompositionUpdate);
		domRoot.addEventListener('compositionend', this._onCompositionEnd);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._domRoot) {
			if (this._onCompositionStart)
				this._domRoot.removeEventListener('compositionstart', this._onCompositionStart);
			if (this._onCompositionUpdate)
				this._domRoot.removeEventListener('compositionupdate', this._onCompositionUpdate);
			if (this._onCompositionEnd) this._domRoot.removeEventListener('compositionend', this._onCompositionEnd);
		}
		this._domRoot = null;
		if (this._ownsComposing) {
			this._setOwnedComposing(false);
		}
		if (activeCompositionOwner?.observer === this) activeCompositionOwner = null;
	}

	private _setOwnedComposing(value: boolean): void {
		if (value) {
			activeCompositionOwner = {
				viewDocument: this.viewDocument,
				observer: this,
			};
		} else if (activeCompositionOwner?.observer === this) {
			activeCompositionOwner = null;
		}
		this.viewDocument._setComposing(value);
		this._ownsComposing = value;
	}

	private _finishComposition(event: Event): void {
		this._setOwnedComposing(false);
		this.fire('compositionend', event);
		// Drain markers queued while composing. The render() call is now
		// safe because isComposing was just cleared. (forceRender is
		// reserved for catastrophic desync — see Renderer.forceRender.)
		if (this._renderer) this._renderer.render();
	}

	private _isMisdirectedCompositionEvent(): boolean {
		const activeOwner = activeCompositionOwner;
		return Boolean(activeOwner && activeOwner.viewDocument !== this.viewDocument && activeOwner.viewDocument.isComposing);
	}
}
