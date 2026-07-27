// SPDX-License-Identifier: MIT

import { Observable } from './observable.js';

export class FocusTracker extends Observable {
	private readonly _elements = new Set<HTMLElement>();
	private _document: Document | null = null;
	private readonly _onFocusIn = (event: FocusEvent) => this._handleFocus(event);
	private readonly _onFocusOut = (event: FocusEvent) => this._handleBlur(event);

	constructor() {
		super();
		this.set('isFocused', false);
		this.set('focusedElement', null);
	}

	get isFocused(): boolean {
		return this.get('isFocused') as boolean;
	}

	get focusedElement(): HTMLElement | null {
		return this.get('focusedElement') as HTMLElement | null;
	}

	add(element: HTMLElement): void {
		if (this._elements.has(element)) return;
		this._elements.add(element);
		this._ensureDocument(element.ownerDocument);
	}

	remove(element: HTMLElement): void {
		if (!this._elements.delete(element)) return;
		if (this.focusedElement === element) {
			this.set('focusedElement', null);
			this.set('isFocused', false);
		}
		if (this._elements.size === 0) this._detachDocument();
	}

	destroy(): void {
		this._detachDocument();
		this._elements.clear();
		this.set('focusedElement', null);
		this.set('isFocused', false);
	}

	private _ensureDocument(doc: Document | null): void {
		if (!doc || this._document === doc) return;
		this._detachDocument();
		this._document = doc;
		doc.addEventListener('focusin', this._onFocusIn, true);
		doc.addEventListener('focusout', this._onFocusOut, true);
	}

	private _detachDocument(): void {
		if (!this._document) return;
		this._document.removeEventListener('focusin', this._onFocusIn, true);
		this._document.removeEventListener('focusout', this._onFocusOut, true);
		this._document = null;
	}

	private _handleFocus(event: FocusEvent): void {
		const target = event.target as HTMLElement | null;
		if (!target || !this._isTracked(target)) return;
		this.set('focusedElement', target);
		this.set('isFocused', true);
	}

	private _handleBlur(event: FocusEvent): void {
		const target = event.target as HTMLElement | null;
		if (!target || !this._isTracked(target)) return;
		const related = event.relatedTarget as HTMLElement | null;
		if (related && this._isTracked(related)) return;
		this.set('focusedElement', null);
		this.set('isFocused', false);
	}

	private _isTracked(element: HTMLElement): boolean {
		for (const tracked of this._elements) {
			if (tracked === element || tracked.contains(element)) return true;
		}
		return false;
	}
}
