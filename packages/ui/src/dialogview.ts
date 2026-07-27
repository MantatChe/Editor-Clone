// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import View from './view.js';
import { themeVar } from './theme.js';

export interface DialogViewOptions {
	readonly title?: string;
	readonly modal?: boolean;
	readonly label?: string;
	readonly locale?: Locale;
}

const FOCUSABLE = 'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])';
const MODAL_SCROLL_LOCKS = new WeakMap<
	Document,
	{ count: number; bodyOverflow: string; documentElementOverflow: string }
>();
const MODAL_DIALOG_SELECTOR = [
	'[aria-modal="true"]',
	'dialog[open]',
	'.modal.show',
	'.modal[style*="display: block"]',
].join(',');

export function isModalDialogOpen(root: Document | HTMLElement | null | undefined = globalThis.document): boolean {
	const doc = root instanceof Document ? root : (root?.ownerDocument ?? globalThis.document);
	if (!doc) return false;
	const candidates = [...doc.querySelectorAll<HTMLElement>(MODAL_DIALOG_SELECTOR)];
	return candidates.some(isVisibleModalElement);
}

export default class DialogView extends View {
	private readonly _modal: boolean;
	private _previouslyFocusedElement: HTMLElement | null = null;
	private _scrollLockDocument: Document | null = null;

	constructor(options: DialogViewOptions = {}) {
		super();
		this._modal = options.modal === true;
		this.set({
			title: options.title ?? '',
			label: options.label ?? options.title ?? 'Dialog',
			isOpen: false,
			locale: options.locale,
		});
	}

	open(): void {
		if (!this.element) this.render();
		if (!this.element) return;
		const activeElement = this.element.ownerDocument.activeElement;
		this._previouslyFocusedElement =
			activeElement instanceof HTMLElement && !this.element.contains(activeElement) ? activeElement : null;
		this.set('isOpen', true);
		this.element.hidden = false;
		this.element.style.display = 'block';
		this._lockModalScroll();
		(this._firstFocusable() ?? this.element).focus();
		this.fire('open');
	}

	close(): void {
		if (!this.element || this.element.hidden) return;
		this.set('isOpen', false);
		this.element.hidden = true;
		this.element.style.display = 'none';
		this._unlockModalScroll();
		this.fire('close');
		this._restorePreviousFocus();
	}

	override destroy(): void {
		this._unlockModalScroll();
		super.destroy();
	}

	get isOpen(): boolean {
		return Boolean(this.get('isOpen')) && !!this.element && !this.element.hidden;
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = this._modal ? 'ck ck-dialog ck-dialog_modal' : 'ck ck-dialog';
		element.setAttribute('role', 'dialog');
		element.setAttribute('aria-label', String(this.get('label') ?? 'Dialog'));
		if (this._modal) element.setAttribute('aria-modal', 'true');
		element.tabIndex = -1;
		element.hidden = true;
		element.addEventListener('keydown', event => this._handleKeydown(event));
		Object.assign(element.style, {
			position: this._modal ? 'fixed' : 'absolute',
			display: 'none',
			inset: this._modal ? '20% auto auto 50%' : '',
			transform: this._modal ? 'translateX(-50%)' : '',
			minWidth: '16rem',
			maxWidth: 'calc(100vw - 2rem)',
			boxSizing: 'border-box',
			whiteSpace: 'normal',
			overflowWrap: 'break-word',
			padding: '0.75rem',
			border: `1px solid ${themeVar('panelBorder')}`,
			borderRadius: themeVar('borderRadius'),
			background: themeVar('panelBackground'),
			boxShadow: themeVar('panelShadow'),
			zIndex: this._modal ? '100' : '70',
			userSelect: 'text',
			WebkitUserSelect: 'text',
		});
		(element.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect = 'text';
		element.style.setProperty('-webkit-user-select', 'text');
		return element;
	}

	private _handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			if (event.defaultPrevented) return;
			event.preventDefault();
			this.close();
			return;
		}
		if (!this._modal || event.key !== 'Tab') return;
		const focusables = [...(this.element?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
			el => isVisibleFocusableElement(el),
		);
		if (focusables.length === 0) return;
		const first = focusables[0]!;
		const last = focusables[focusables.length - 1]!;
		const activeElement = this.element?.ownerDocument.activeElement;
		if (event.shiftKey && activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}

	private _firstFocusable(): HTMLElement | null {
		return [...(this.element?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].find(isVisibleFocusableElement) ?? null;
	}

	private _restorePreviousFocus(): void {
		const target = this._previouslyFocusedElement;
		this._previouslyFocusedElement = null;
		if (!target?.isConnected || target.hasAttribute('disabled')) return;
		target.focus();
	}

	private _lockModalScroll(): void {
		if (!this._modal || this._scrollLockDocument || !this.element) return;
		const doc = this.element.ownerDocument;
		const body = doc.body;
		const documentElement = doc.documentElement;
		if (!body || !documentElement) return;
		const existing = MODAL_SCROLL_LOCKS.get(doc);
		if (existing) {
			existing.count++;
		} else {
			MODAL_SCROLL_LOCKS.set(doc, {
				count: 1,
				bodyOverflow: body.style.overflow,
				documentElementOverflow: documentElement.style.overflow,
			});
			body.style.overflow = 'hidden';
			documentElement.style.overflow = 'hidden';
		}
		this._scrollLockDocument = doc;
	}

	private _unlockModalScroll(): void {
		const doc = this._scrollLockDocument;
		if (!doc) return;
		this._scrollLockDocument = null;
		const lock = MODAL_SCROLL_LOCKS.get(doc);
		if (!lock) return;
		lock.count--;
		if (lock.count > 0) return;
		MODAL_SCROLL_LOCKS.delete(doc);
		if (doc.body) doc.body.style.overflow = lock.bodyOverflow;
		if (doc.documentElement) doc.documentElement.style.overflow = lock.documentElementOverflow;
	}
}

function isVisibleModalElement(element: HTMLElement): boolean {
	if (element.hidden) return false;
	if (element.getAttribute('aria-hidden') === 'true') return false;
	const style = element.ownerDocument.defaultView?.getComputedStyle(element);
	if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
	return true;
}

function isVisibleFocusableElement(element: HTMLElement): boolean {
	if (element.hasAttribute('disabled')) return false;
	let current: HTMLElement | null = element;
	while (current) {
		if (current.hidden || current.getAttribute('aria-hidden') === 'true') return false;
		const style = current.ownerDocument.defaultView?.getComputedStyle(current);
		if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
		current = current.parentElement;
	}
	return true;
}
