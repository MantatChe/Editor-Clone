// SPDX-License-Identifier: MIT

export const DEFAULT_EMAIL_QUOTED_THREAD_SELECTORS = Object.freeze([
	'blockquote[type="cite"]',
	'.gmail_quote',
	'[data-email-quoted-thread]',
]);

export interface EmailQuotedThreadToggleEvent {
	readonly element: HTMLElement;
	readonly expanded: boolean;
	readonly index: number;
}

export interface EmailQuotedThreadControllerOptions {
	readonly selectors?: readonly string[];
	readonly placeholderLabel?: string;
	readonly hideLabel?: string;
	readonly buttonClass?: string;
	readonly onToggle?: (event: EmailQuotedThreadToggleEvent) => void;
}

interface QuotedThreadState {
	readonly element: HTMLElement;
	readonly button: HTMLButtonElement;
	readonly originalHidden: boolean;
	readonly originalAriaHidden: string | null;
	readonly originalId: string | null;
	expanded: boolean;
}

/**
 * Editing-only quoted-message disclosure controller.
 *
 * It never clones or deletes quoted markup. `destroy()` restores every original
 * `hidden`, `aria-hidden`, and `id` attribute and removes generated controls.
 */
export default class EmailQuotedThreadController {
	private readonly _states = new Map<HTMLElement, QuotedThreadState>();
	private readonly _selectors: readonly string[];
	private _nextId = 1;

	constructor(
		private readonly _root: HTMLElement,
		private readonly _options: EmailQuotedThreadControllerOptions = {},
	) {
		this._selectors =
			_options.selectors?.map(selector => selector.trim()).filter(Boolean) ??
			DEFAULT_EMAIL_QUOTED_THREAD_SELECTORS;
	}

	get count(): number {
		return this._states.size;
	}

	refresh(): number {
		const candidates = this._queryCandidates().filter(
			element => !this._hasMatchedAncestor(element),
		);
		const current = new Set(candidates);
		for (const [element, state] of [...this._states]) {
			if (current.has(element) && this._root.contains(element)) continue;
			this._restoreState(state);
			this._states.delete(element);
		}
		for (const element of candidates) {
			if (!this._states.has(element)) this._register(element);
		}
		this._syncIndexes();
		return this._states.size;
	}

	showAll(): void {
		for (const state of this._states.values()) this._setExpanded(state, true);
	}

	hideAll(): void {
		for (const state of this._states.values()) this._setExpanded(state, false);
	}

	toggle(element: HTMLElement): boolean {
		const state = this._states.get(element);
		if (!state) return false;
		this._setExpanded(state, !state.expanded);
		return true;
	}

	destroy(): void {
		for (const state of [...this._states.values()]) this._restoreState(state);
		this._states.clear();
	}

	private _queryCandidates(): HTMLElement[] {
		const found = new Set<HTMLElement>();
		for (const selector of this._selectors) {
			try {
				for (const element of this._root.querySelectorAll<HTMLElement>(selector)) found.add(element);
			} catch {
				// Invalid application selectors are ignored independently.
			}
		}
		return [...found].sort(compareDocumentOrder);
	}

	private _hasMatchedAncestor(element: HTMLElement): boolean {
		for (const candidate of this._states.keys()) {
			if (candidate !== element && candidate.contains(element)) return true;
		}
		for (const selector of this._selectors) {
			try {
				const ancestor = element.parentElement?.closest(selector);
				if (ancestor && this._root.contains(ancestor)) return true;
			} catch {
				// Ignore invalid selectors as in `_queryCandidates`.
			}
		}
		return false;
	}

	private _register(element: HTMLElement): void {
		const originalId = element.getAttribute('id');
		const id = originalId || `editor-clone-email-quoted-thread-${this._nextId++}`;
		if (!originalId) element.id = id;
		const button = element.ownerDocument.createElement('button');
		button.type = 'button';
		button.dataset.editorCloneEmailQuoteToggle = 'true';
		button.className = [
			'editor-clone-email-quote-toggle',
			this._options.buttonClass?.trim() ?? '',
		].filter(Boolean).join(' ');
		button.setAttribute('aria-controls', id);
		Object.assign(button.style, {
			display: 'inline-flex',
			alignItems: 'center',
			margin: '0.25rem 0',
			padding: '0.25rem 0.5rem',
			border: '1px solid currentColor',
			borderRadius: '999px',
			background: 'transparent',
			color: 'inherit',
			font: 'inherit',
			cursor: 'pointer',
		});
		const state: QuotedThreadState = {
			element,
			button,
			originalHidden: element.hidden,
			originalAriaHidden: element.getAttribute('aria-hidden'),
			originalId,
			expanded: false,
		};
		button.addEventListener('click', () => this._setExpanded(state, !state.expanded));
		element.parentNode?.insertBefore(button, element);
		this._states.set(element, state);
		this._setExpanded(state, false, false);
	}

	private _setExpanded(state: QuotedThreadState, expanded: boolean, notify = true): void {
		state.expanded = expanded;
		state.element.hidden = !expanded;
		if (expanded) {
			if (state.originalAriaHidden === null) state.element.removeAttribute('aria-hidden');
			else state.element.setAttribute('aria-hidden', state.originalAriaHidden);
		} else {
			state.element.setAttribute('aria-hidden', 'true');
		}
		state.button.setAttribute('aria-expanded', String(expanded));
		state.button.textContent = expanded
			? (this._options.hideLabel ?? 'Hide quoted message')
			: (this._options.placeholderLabel ?? 'Show quoted message');
		if (notify) {
			this._options.onToggle?.({
				element: state.element,
				expanded,
				index: [...this._states.keys()].indexOf(state.element),
			});
		}
	}

	private _syncIndexes(): void {
		let index = 0;
		for (const state of this._states.values()) {
			state.button.dataset.quotedThreadIndex = String(index++);
		}
	}

	private _restoreState(state: QuotedThreadState): void {
		state.button.remove();
		state.element.hidden = state.originalHidden;
		if (state.originalAriaHidden === null) state.element.removeAttribute('aria-hidden');
		else state.element.setAttribute('aria-hidden', state.originalAriaHidden);
		if (state.originalId === null) state.element.removeAttribute('id');
		else state.element.id = state.originalId;
	}
}

function compareDocumentOrder(left: HTMLElement, right: HTMLElement): number {
	const position = left.compareDocumentPosition(right);
	if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
	if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;
	return 0;
}
