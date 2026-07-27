// SPDX-License-Identifier: MIT

import { themeVar } from './theme.js';
import View from './view.js';

export type ContextMenuItem = View | '|';

/**
 * Accessible, viewport-clamped menu used for editor context actions.
 *
 * The menu follows the ARIA menu keyboard contract without trapping Tab.
 */
export default class ContextMenuView extends View {
	private readonly _items: ContextMenuItem[] = [];
	private _returnFocusTo: HTMLElement | null = null;

	constructor() {
		super();
		this.set('label', 'Context menu');
		this.on('change:label', () => this._syncLabel());
	}

	setItems(items: ReadonlyArray<ContextMenuItem>): void {
		for (const item of this._items) {
			if (item !== '|') {
				this.unregisterChild(item);
				if (!item.isDestroyed) item.destroy();
			}
		}
		this._items.length = 0;
		this._items.push(...items);
		if (this.isRendered) this._renderItems();
	}

	get itemCount(): number {
		return this._items.reduce((count, item) => count + (item === '|' ? 0 : 1), 0);
	}

	openAt(left: number, top: number, returnFocusTo: HTMLElement): void {
		if (!this.isRendered) this.render();
		if (!this.element || this.itemCount === 0) return;
		this._returnFocusTo = returnFocusTo;
		this.element.hidden = false;
		this.element.style.display = 'flex';
		this.element.setAttribute('aria-hidden', 'false');

		const { x, y } = clampToViewport(this.element, left, top);
		this.element.style.left = `${x}px`;
		this.element.style.top = `${y}px`;
		this._focusItem(0);
	}

	close(restoreFocus = false): void {
		if (!this.element || this.element.hidden) return;
		this.element.hidden = true;
		this.element.style.display = 'none';
		this.element.setAttribute('aria-hidden', 'true');
		if (restoreFocus) this._returnFocusTo?.focus({ preventScroll: true });
		this.fire('close');
	}

	get isOpen(): boolean {
		return Boolean(this.element && !this.element.hidden);
	}

	override render(): void {
		if (this.isRendered) return;
		super.render();
		this._syncLabel();
		this._renderItems();
		this.element?.addEventListener('keydown', this._onKeyDown);
		this.element?.addEventListener('click', this._onClick);
	}

	override destroy(): void {
		if (this.isDestroyed) return;
		this.element?.removeEventListener('keydown', this._onKeyDown);
		this.element?.removeEventListener('click', this._onClick);
		this._returnFocusTo = null;
		this.setItems([]);
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = 'ck ck-context-menu';
		element.setAttribute('role', 'menu');
		element.setAttribute('aria-hidden', 'true');
		element.hidden = true;
		styleContextMenu(element);
		return element;
	}

	private _renderItems(): void {
		if (!this.element) return;
		this.element.replaceChildren();

		for (const item of this._items) {
			if (item === '|') {
				const separator = document.createElement('div');
				separator.className = 'ck ck-context-menu__separator';
				separator.setAttribute('role', 'separator');
				styleSeparator(separator);
				this.element.append(separator);
				continue;
			}

			item.render();
			if (!item.element) continue;
			this.registerChild(item);
			item.element.classList.add('ck-context-menu__item');
			item.element.setAttribute('role', 'menuitem');
			item.element.setAttribute('tabindex', '-1');
			if (!item.element.hasAttribute('aria-label')) {
				const label = String(item.get('label') ?? '').trim();
				if (label) item.element.setAttribute('aria-label', label);
			}
			this.element.append(item.element);
		}
		this._syncRovingTabIndex(0);
	}

	private readonly _onClick = (event: MouseEvent): void => {
		const target = event.target;
		if (!(target instanceof Element) || !target.closest('[role="menuitem"]')) return;
		this.close(true);
	};

	private readonly _onKeyDown = (event: KeyboardEvent): void => {
		const items = this._focusableItems();
		if (items.length === 0) return;
		const current = items.findIndex(item => item === document.activeElement);

		switch (event.key) {
			case 'Escape':
				event.preventDefault();
				event.stopPropagation();
				this.close(true);
				return;
			case 'ArrowDown':
				event.preventDefault();
				this._focusItem(current < 0 ? 0 : (current + 1) % items.length);
				return;
			case 'ArrowUp':
				event.preventDefault();
				this._focusItem(current <= 0 ? items.length - 1 : current - 1);
				return;
			case 'Home':
				event.preventDefault();
				this._focusItem(0);
				return;
			case 'End':
				event.preventDefault();
				this._focusItem(items.length - 1);
				return;
			case 'Tab':
				this.close(false);
				return;
			default:
				return;
		}
	};

	private _focusItem(index: number): void {
		const items = this._focusableItems();
		if (items.length === 0) return;
		const normalized = Math.max(0, Math.min(index, items.length - 1));
		this._syncRovingTabIndex(normalized);
		items[normalized]?.focus({ preventScroll: true });
	}

	private _syncRovingTabIndex(activeIndex: number): void {
		this._focusableItems().forEach((item, index) => {
			item.setAttribute('tabindex', index === activeIndex ? '0' : '-1');
		});
	}

	private _focusableItems(): HTMLElement[] {
		if (!this.element) return [];
		return [...this.element.querySelectorAll<HTMLElement>('[role="menuitem"]')].filter(
			item => !item.hidden && item.getAttribute('aria-disabled') !== 'true',
		);
	}

	private _syncLabel(): void {
		if (!this.element) return;
		const label = String(this.get('label') ?? '').trim();
		if (label) this.element.setAttribute('aria-label', label);
		else this.element.removeAttribute('aria-label');
	}
}

function clampToViewport(
	element: HTMLElement,
	requestedLeft: number,
	requestedTop: number,
): { x: number; y: number } {
	const win = element.ownerDocument.defaultView;
	const viewportWidth = win?.innerWidth ?? Number.POSITIVE_INFINITY;
	const viewportHeight = win?.innerHeight ?? Number.POSITIVE_INFINITY;
	const rect = element.getBoundingClientRect();
	const margin = 8;
	return {
		x: Math.max(margin, Math.min(requestedLeft, viewportWidth - rect.width - margin)),
		y: Math.max(margin, Math.min(requestedTop, viewportHeight - rect.height - margin)),
	};
}

function styleContextMenu(element: HTMLElement): void {
	Object.assign(element.style, {
		position: 'fixed',
		zIndex: '10000',
		display: 'none',
		flexDirection: 'column',
		minWidth: '12rem',
		maxWidth: 'min(22rem, calc(100vw - 1rem))',
		maxHeight: 'calc(100vh - 1rem)',
		overflowY: 'auto',
		padding: '0.25rem',
		border: `1px solid ${themeVar('panelBorder')}`,
		borderRadius: themeVar('borderRadius'),
		background: themeVar('panelBackground'),
		boxShadow: '0 0.5rem 1.5rem rgb(0 0 0 / 0.2)',
	});
}

function styleSeparator(element: HTMLElement): void {
	Object.assign(element.style, {
		height: '1px',
		margin: '0.25rem 0',
		background: themeVar('panelBorder'),
	});
}
