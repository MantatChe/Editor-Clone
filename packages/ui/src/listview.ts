// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import ListItemView, { type ListItemDefinition } from './listitemview.js';
import View from './view.js';

export default class ListView extends View {
	readonly items: ListItemView[] = [];

	constructor(locale?: Locale, items: readonly ListItemDefinition[] = []) {
		super();
		this.set({ locale, role: 'listbox' });
		this.setItems(items);
	}

	setItems(items: readonly ListItemDefinition[]): void {
		for (const item of this.items) item.destroy();
		this.items.length = 0;
		for (const definition of items) {
			const item = new ListItemView(this.get('locale') as Locale | undefined, definition);
			item.on('execute', (_info, value) => this.fire('execute', value, item));
			item.on('change:isVisible', () => this._syncItemSetPositions());
			this.items.push(item);
		}
		if (this.element) this._renderItems();
	}

	override focus(): void {
		(this.items.find(item => isFocusableListItem(item))?.element ?? this.element)?.focus();
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = 'ck ck-list';
		element.setAttribute('role', String(this.get('role') ?? 'listbox'));
		element.addEventListener('keydown', event => this._onKeydown(event));
		Object.assign(element.style, {
			display: 'flex',
			flexDirection: 'column',
			minWidth: '10rem',
			padding: '0.25rem 0',
			boxSizing: 'border-box',
		});
		this._renderItems(element);
		return element;
	}

	private _renderItems(host = this.element): void {
		if (!host) return;
		host.replaceChildren();
		for (const item of this.items) {
			item.render();
			if (item.element) host.appendChild(item.element);
		}
		this._syncItemSetPositions();
	}

	private _syncItemSetPositions(): void {
		const visible = this.items.filter(item => item.get('isVisible') !== false);
		for (const item of this.items) {
			if (!item.element) continue;
			const index = visible.indexOf(item);
			if (index === -1) {
				item.element.removeAttribute('aria-posinset');
				item.element.removeAttribute('aria-setsize');
				continue;
			}
			item.element.setAttribute('aria-posinset', String(index + 1));
			item.element.setAttribute('aria-setsize', String(visible.length));
		}
	}

	private _onKeydown(event: KeyboardEvent): void {
		const focusable = this.items.filter(item => isFocusableListItem(item) && item.element);
		if (focusable.length === 0) return;
		const current = focusable.findIndex(item => item.element === document.activeElement);
		let next = current;
		if (event.key === 'ArrowDown') next = current < focusable.length - 1 ? current + 1 : 0;
		else if (event.key === 'ArrowUp') next = current > 0 ? current - 1 : focusable.length - 1;
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = focusable.length - 1;
		else return;
		event.preventDefault();
		focusable[Math.max(0, next)]?.focus();
	}
}

function isFocusableListItem(item: ListItemView): boolean {
	return item.get('isEnabled') !== false && item.get('isVisible') !== false;
}
