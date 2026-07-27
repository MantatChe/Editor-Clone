// SPDX-License-Identifier: MIT

import {
	ToolbarView,
	View,
	applyUiLanguageAttributes,
	translate,
	type ToolbarItem,
	type ToolbarLocale,
} from '@editor-clone/ui';
import {
	CONTEXTUAL_TOOLBAR_ATTRIBUTE,
	CONTEXTUAL_TOOLBAR_CLASS,
	CONTEXTUAL_TOOLBAR_TARGET_ATTRIBUTE,
} from './constants.js';
import type { ContextualToolbarAnchor, ContextualToolbarPosition, ContextualToolbarWidgetName } from './types.js';

/** DOM view for the selected-widget contextual toolbar. */
export default class ContextualToolbarView extends View {
	readonly toolbarView: ToolbarView;

	private _items: ToolbarItem[] = [];
	private _lastPosition: ContextualToolbarPosition | null = null;
	private readonly _onKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Tab') return;
		if (!this.isOpen) return;

		event.preventDefault();
		this._focusAdjacentControl(event.shiftKey ? -1 : 1);
	};

	constructor(locale?: ToolbarLocale) {
		super();
		this.toolbarView = new ToolbarView(locale);
		this.toolbarView.set({ label: translate(locale, 'Contextual widget toolbar'), wrapAround: true, locale });
		this.registerChild(this.toolbarView);
		this.toolbarView.on('escape', () => {
			this.close();
			this.fire('escape');
		});
		this.set({ isOpen: false, locale, widget: null });
	}

	setItems(items: ReadonlyArray<ToolbarItem>): void {
		this._items = items.slice();
		this.toolbarView.setItems(this._items);
	}

	open(anchor: ContextualToolbarAnchor): void {
		if (!this.element) this.render();
		if (!this.element) return;
		this.set('isOpen', true);
		this.set('widget', anchor.widget, { silent: true });
		this.element.hidden = false;
		this.element.removeAttribute('aria-hidden');
		this.element.style.display = 'inline-flex';
		this.element.setAttribute(CONTEXTUAL_TOOLBAR_TARGET_ATTRIBUTE, anchor.widget);
		this.element.setAttribute('aria-label', translate(this, `Contextual widget toolbar for ${anchor.widget}`));
		this.updatePosition(anchor);
	}

	updatePosition(anchor: ContextualToolbarAnchor): void {
		if (!this.element || this.element.hidden) return;
		const rect = this.element.getBoundingClientRect();
		const width = rect.width || this.element.offsetWidth || estimateToolbarWidth(this._items.length);
		const height = rect.height || this.element.offsetHeight || 40;
		const offset = typeof anchor.offset === 'number' && Number.isFinite(anchor.offset) ? anchor.offset : 8;
		const scaleX = normalizeViewportScale(anchor.viewportScaleX);
		const scaleY = normalizeViewportScale(anchor.viewportScaleY);
		const targetLeft = (anchor.rect.left - anchor.containerRect.left) / scaleX;
		const targetTop = (anchor.rect.top - anchor.containerRect.top) / scaleY;
		const targetWidth = anchor.rect.width / scaleX;
		const targetHeight = anchor.rect.height / scaleY;
		const containerWidth = (anchor.containerRect.width || anchor.viewportWidth) / scaleX;
		const containerHeight = (anchor.containerRect.height || anchor.viewportHeight) / scaleY;
		const targetMiddle = targetLeft + targetWidth / 2;
		const maxLeft = Math.max(0, containerWidth - width);
		const left = Math.max(0, Math.min(maxLeft, targetMiddle - width / 2));
		const topAbove = targetTop - height - offset;
		let top = topAbove;
		let placement: ContextualToolbarPosition['placement'] = 'top';
		if (top < 0) {
			top = targetTop + targetHeight + offset;
			placement = 'bottom';
		}
		const maxTop = Math.max(0, containerHeight - height);
		this._lastPosition = { left: Math.round(left), top: Math.round(Math.max(0, Math.min(maxTop, top))), placement };
		this.element.dataset.editorCloneContextualToolbarPlacement = placement;
		Object.assign(this.element.style, {
			left: `${this._lastPosition.left}px`,
			top: `${this._lastPosition.top}px`,
		});
	}

	close(): void {
		if (!this.element) return;
		this.set('isOpen', false);
		this.element.hidden = true;
		this.element.setAttribute('aria-hidden', 'true');
		this.element.style.display = 'none';
		this.element.parentNode?.removeChild(this.element);
	}

	override focus(): void {
		if (!this.element || this.element.hidden) return;
		this._focusControl(0);
		if (!this.element.contains(document.activeElement)) this.element.focus();
	}

	get isOpen(): boolean {
		return Boolean(this.get('isOpen')) && !!this.element && !this.element.hidden;
	}

	get widget(): ContextualToolbarWidgetName | null {
		const value = this.get('widget');
		return typeof value === 'string' ? (value as ContextualToolbarWidgetName) : null;
	}

	get lastPosition(): ContextualToolbarPosition | null {
		return this._lastPosition;
	}

	override destroy(): void {
		this.element?.removeEventListener('keydown', this._onKeyDown);
		this._items.length = 0;
		this._lastPosition = null;
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = `ck ${CONTEXTUAL_TOOLBAR_CLASS}`;
		element.setAttribute(CONTEXTUAL_TOOLBAR_ATTRIBUTE, 'true');
		element.setAttribute('role', 'group');
		element.setAttribute('aria-label', translate(this, 'Contextual widget toolbar'));
		element.setAttribute('aria-live', 'polite');
		applyUiLanguageAttributes(element, this);
		element.setAttribute('aria-hidden', 'true');
		element.hidden = true;
		Object.assign(element.style, {
			position: 'absolute',
			display: 'none',
			alignItems: 'center',
			boxSizing: 'border-box',
			zIndex: '64',
			maxWidth: 'min(42rem, calc(100vw - 16px))',
			filter: 'drop-shadow(0 10px 24px rgba(0,0,0,.18))',
		});
		element.addEventListener('keydown', this._onKeyDown);

		this.toolbarView.render();
		if (this.toolbarView.element) {
			this.toolbarView.element.style.width = 'auto';
			this.toolbarView.element.style.border = '1px solid #bfc5cc';
			this.toolbarView.element.style.borderRadius = '6px';
			this.toolbarView.element.style.overflow = 'visible';
			this.toolbarView.element.style.background = '#fff';
			element.appendChild(this.toolbarView.element);
		}
		return element;
	}

	private _focusAdjacentControl(delta: 1 | -1): void {
		const focusables = this._focusableControls();
		if (focusables.length === 0) {
			this.element?.focus();
			return;
		}

		const active = document.activeElement;
		const current = focusables.findIndex(element => element === active || element.contains(active));
		const next = current < 0 ? (delta > 0 ? 0 : focusables.length - 1) : current + delta;
		this._focusControl(next, focusables);
	}

	private _focusControl(index: number, controls = this._focusableControls()): void {
		if (controls.length === 0) {
			this.element?.focus();
			return;
		}

		const normalized = ((index % controls.length) + controls.length) % controls.length;
		controls.forEach((element, controlIndex) => {
			element.setAttribute('tabindex', controlIndex === normalized ? '0' : '-1');
		});
		controls[normalized]?.focus();
	}

	private _focusableControls(): HTMLElement[] {
		if (!this.element) return [];
		return [...this.element.querySelectorAll<HTMLElement>(CONTEXTUAL_TOOLBAR_FOCUSABLE_SELECTOR)].filter(
			isUsableToolbarControl,
		);
	}
}

function estimateToolbarWidth(itemCount: number): number {
	return Math.max(96, itemCount * 38 + 16);
}

const CONTEXTUAL_TOOLBAR_FOCUSABLE_SELECTOR = [
	'button',
	'select',
	'input',
	'textarea',
	'a[href]',
	'[role="button"]',
	'[tabindex]',
].join(',');

function isUsableToolbarControl(element: HTMLElement): boolean {
	if (element.hidden || element.closest('[hidden], [aria-hidden="true"]')) return false;
	if (
		(element instanceof HTMLButtonElement ||
			element instanceof HTMLInputElement ||
			element instanceof HTMLSelectElement ||
			element instanceof HTMLTextAreaElement) &&
		element.disabled
	) {
		return false;
	}
	return true;
}

function normalizeViewportScale(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
}
