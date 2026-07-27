// SPDX-License-Identifier: MIT

import {
	ToolbarView,
	View,
	applyUiLanguageAttributes,
	themeVar,
	translate,
	type ToolbarItem,
	type ToolbarLocale,
} from '@editor-clone/ui';
import { FLOATING_TOOLBAR_ANCHOR_ATTRIBUTE, FLOATING_TOOLBAR_ATTRIBUTE, FLOATING_TOOLBAR_CLASS } from './constants.js';
import { positionFloatingToolbar } from './positioning.js';
import type { FloatingToolbarAnchor, FloatingToolbarPosition } from './types.js';

/** Floating inline toolbar view anchored to a text selection rectangle. */
export default class FloatingToolbarView extends View {
	readonly toolbarView: ToolbarView;

	private _items: ToolbarItem[] = [];
	private _lastPosition: FloatingToolbarPosition | null = null;

	constructor(locale?: ToolbarLocale) {
		super();
		this.toolbarView = new ToolbarView(locale);
		this.toolbarView.set({ label: translate(locale, 'Floating inline toolbar'), wrapAround: true, locale });
		this.registerChild(this.toolbarView);
		this.toolbarView.on('escape', () => {
			this.close();
			this.fire('escape');
		});
		this.set({ isOpen: false, locale });
	}

	setItems(items: ReadonlyArray<ToolbarItem>): void {
		this._items = items.slice();
		this.toolbarView.setItems(this._items);
	}

	open(anchor: FloatingToolbarAnchor): void {
		if (!this.element) this.render();
		if (!this.element) return;
		this.set('isOpen', true);
		this.element.hidden = false;
		this.element.removeAttribute('aria-hidden');
		this.element.style.display = 'inline-flex';
		this.element.setAttribute(FLOATING_TOOLBAR_ANCHOR_ATTRIBUTE, 'selection');
		this.updatePosition(anchor);
	}

	updatePosition(anchor: FloatingToolbarAnchor): void {
		if (!this.element || this.element.hidden) return;
		const rect = this.element.getBoundingClientRect();
		const position = positionFloatingToolbar({
			...anchor,
			panelWidth: rect.width || this.element.offsetWidth || estimateToolbarWidth(this._items.length),
			panelHeight: rect.height || this.element.offsetHeight || 40,
			containerScrollLeft: anchor.containerScrollLeft ?? 0,
			containerScrollTop: anchor.containerScrollTop ?? 0,
		});
		this._lastPosition = position;
		this.element.dataset.editorCloneFloatingToolbarPlacement = position.placement;
		Object.assign(this.element.style, {
			left: `${position.left}px`,
			top: `${position.top}px`,
		});
		this._positionTip(
			anchor,
			position,
			rect.width || this.element.offsetWidth || estimateToolbarWidth(this._items.length),
		);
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
		const target = this.element.querySelector<HTMLElement>('[tabindex="0"]:not([hidden]), button:not([hidden])');
		(target ?? this.element).focus();
	}

	get isOpen(): boolean {
		return Boolean(this.get('isOpen')) && !!this.element && !this.element.hidden;
	}

	get lastPosition(): FloatingToolbarPosition | null {
		return this._lastPosition;
	}

	override destroy(): void {
		this._items.length = 0;
		this._lastPosition = null;
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = `ck ${FLOATING_TOOLBAR_CLASS}`;
		element.setAttribute(FLOATING_TOOLBAR_ATTRIBUTE, 'true');
		element.setAttribute('role', 'group');
		element.setAttribute('aria-label', translate(this, 'Floating inline toolbar'));
		applyUiLanguageAttributes(element, this);
		element.setAttribute('aria-hidden', 'true');
		element.hidden = true;
		Object.assign(element.style, {
			position: 'absolute',
			display: 'none',
			alignItems: 'center',
			boxSizing: 'border-box',
			zIndex: '60',
			maxWidth: 'min(38rem, calc(100vw - 16px))',
			filter: 'drop-shadow(0 10px 24px rgba(0,0,0,.18))',
		});

		this.toolbarView.render();
		if (this.toolbarView.element) {
			this.toolbarView.element.style.width = 'auto';
			this.toolbarView.element.style.border = '1px solid #bfc5cc';
			this.toolbarView.element.style.borderRadius = '6px';
			this.toolbarView.element.style.overflow = 'visible';
			this.toolbarView.element.style.background = '#fff';
			element.appendChild(this.toolbarView.element);
		}
		const tip = document.createElement('span');
		tip.className = 'ck ck-floating-toolbar__tip';
		tip.setAttribute('aria-hidden', 'true');
		Object.assign(tip.style, {
			position: 'absolute',
			width: '10px',
			height: '10px',
			transform: 'rotate(45deg)',
			pointerEvents: 'none',
			boxSizing: 'border-box',
			background: themeVar('panelBackground'),
			border: `1px solid ${themeVar('panelBorder')}`,
			zIndex: '-1',
		});
		element.appendChild(tip);
		return element;
	}

	private _positionTip(anchor: FloatingToolbarAnchor, position: FloatingToolbarPosition, panelWidth: number): void {
		const tip = this.element?.querySelector<HTMLElement>(':scope > .ck-floating-toolbar__tip');
		if (!tip) return;
		const scaleX =
			typeof anchor.viewportScaleX === 'number' && anchor.viewportScaleX > 0 ? anchor.viewportScaleX : 1;
		const targetCenter =
			(anchor.rect.left + anchor.rect.width / 2 - anchor.containerRect.left) / scaleX +
			(anchor.containerScrollLeft ?? 0);
		tip.style.left = `${Math.round(Math.max(8, Math.min(panelWidth - 18, targetCenter - position.left - 5)))}px`;
		if (position.placement === 'top') {
			tip.style.top = '';
			tip.style.bottom = '-5px';
		} else {
			tip.style.top = '-5px';
			tip.style.bottom = '';
		}
	}
}

function estimateToolbarWidth(itemCount: number): number {
	return Math.max(44, itemCount * 38 + 16);
}
