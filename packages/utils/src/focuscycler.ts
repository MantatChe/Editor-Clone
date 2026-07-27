// SPDX-License-Identifier: MIT

import type { FocusTracker } from './focustracker.js';

export interface FocusableView {
	readonly element: HTMLElement;
	focus(): void;
}

export interface FocusableViewsCollection {
	readonly length: number;
	get(index: number): FocusableView | undefined;
}

export class FocusCycler {
	private readonly _focusables: FocusableViewsCollection;
	private readonly _focusTracker: FocusTracker;

	/**
	 * When `false`, focus stops at the first/last item instead of wrapping.
	 *
	 * @see https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/
	 */
	wrapAround: boolean;

	constructor(options: { focusables: FocusableViewsCollection; focusTracker: FocusTracker; wrapAround?: boolean }) {
		this._focusables = options.focusables;
		this._focusTracker = options.focusTracker;
		this.wrapAround = options.wrapAround ?? true;
	}

	focusFirst(): void {
		this._focusAt(0, 1);
	}

	focusLast(): void {
		this._focusAt(this._focusables.length - 1, -1);
	}

	focusNext(): void {
		const current = this._indexOfFocused();
		if (current < 0) {
			this._focusAt(0, 1);
			return;
		}
		if (!this.wrapAround && current >= this._focusables.length - 1) return;
		this._focusAt(current + 1, 1);
	}

	focusPrevious(): void {
		const current = this._indexOfFocused();
		if (current < 0) {
			this._focusAt(this._focusables.length - 1, -1);
			return;
		}
		if (!this.wrapAround && current <= 0) return;
		this._focusAt(current - 1, -1);
	}

	private _indexOfFocused(): number {
		const focused = this._focusTracker.focusedElement;
		if (!focused) return -1;
		for (let i = 0; i < this._focusables.length; i++) {
			const view = this._focusables.get(i);
			if (!isFocusableView(view)) continue;
			if (view.element === focused || view.element.contains(focused)) return i;
		}
		return -1;
	}

	private _focusAt(start: number, step: number): void {
		const len = this._focusables.length;
		if (len === 0) return;

		if (!this.wrapAround) {
			const index = start;
			if (index < 0 || index >= len) return;
			const view = this._focusables.get(index);
			if (isFocusableView(view) && view.element.isConnected) view.focus();
			return;
		}

		let index = ((start % len) + len) % len;
		for (let attempts = 0; attempts < len; attempts++) {
			const view = this._focusables.get(index);
			if (isFocusableView(view) && view.element.isConnected) {
				view.focus();
				return;
			}
			index = (index + step + len) % len;
		}
	}
}

function isFocusableView(value: unknown): value is FocusableView {
	if (!value || typeof value !== 'object') return false;
	const candidate = value as Partial<FocusableView>;
	return candidate.element instanceof HTMLElement && typeof candidate.focus === 'function';
}
