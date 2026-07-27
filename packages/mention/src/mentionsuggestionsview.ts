// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import { mentionLabel } from './mentionutils.js';
import type { ItemRenderer, NormalizedMention } from './types.js';

/** Accessible listbox used by the async mention trigger. */
export default class MentionSuggestionsView extends View {
	private _list: HTMLElement | null = null;
	private _status: HTMLElement | null = null;
	private _items: readonly NormalizedMention[] = [];
	private _itemRenderer: ItemRenderer | null = null;
	private _selectedIndex = 0;
	private _message = 'No mentions';

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, isEnabled: true });
	}

	setItems(items: readonly NormalizedMention[]): void {
		this._items = items;
		if (this._selectedIndex >= items.length) this._selectedIndex = 0;
		this._syncStatus();
		this._syncList();
	}

	setItemRenderer(renderer: ItemRenderer | null | undefined): void {
		this._itemRenderer = renderer ?? null;
		this._syncList();
	}

	setMessage(message: string): void {
		this._message = message;
		this._syncStatus();
		this._syncList();
	}

	getItems(): readonly NormalizedMention[] {
		return this._items;
	}

	getItemCount(): number {
		return this._items.length;
	}

	moveSelection(delta: number): void {
		if (this._items.length === 0) return;
		this._selectedIndex = (this._selectedIndex + delta + this._items.length) % this._items.length;
		this._syncSelectionHighlight();
	}

	getSelectedItem(): NormalizedMention | null {
		return this._items[this._selectedIndex] ?? null;
	}

	commitSelected(): boolean {
		const selected = this.getSelectedItem();
		if (!selected) return false;
		this.fire('execute', selected);
		return true;
	}

	override focus(): void {
		this._list?.querySelector<HTMLButtonElement>('.ck-mention-suggestions__item')?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('div');
		host.className = 'ck ck-mention-suggestions';
		Object.assign(host.style, {
			display: 'grid',
			gap: '0.25rem',
			boxSizing: 'border-box',
		});

		const status = document.createElement('div');
		status.className = 'ck ck-mention-suggestions__status';
		status.setAttribute('role', 'status');
		status.setAttribute('aria-live', 'polite');
		status.setAttribute('aria-atomic', 'true');
		Object.assign(status.style, {
			position: 'absolute',
			width: '1px',
			height: '1px',
			margin: '-1px',
			padding: '0',
			border: '0',
			overflow: 'hidden',
			clip: 'rect(0 0 0 0)',
			whiteSpace: 'nowrap',
		});

		const list = document.createElement('div');
		list.className = 'ck ck-mention-suggestions__list';
		list.setAttribute('role', 'listbox');
		list.setAttribute('aria-label', 'Mention suggestions');
		Object.assign(list.style, {
			display: 'grid',
			gap: '0.2rem',
			maxHeight: '12rem',
			overflowY: 'auto',
		});

		host.append(status, list);
		this._status = status;
		this._list = list;
		this._syncStatus();
		this._syncList();
		return host;
	}

	private _syncStatus(): void {
		const status = this._status;
		if (!status) return;
		const count = this._items.length;
		status.textContent =
			count === 0 ? this._message : `${count} mention suggestion${count === 1 ? '' : 's'} available.`;
	}

	private _syncList(): void {
		const list = this._list;
		if (!list) return;
		list.replaceChildren();

		if (this._items.length === 0) {
			const empty = document.createElement('p');
			empty.className = 'ck ck-mention-suggestions__empty';
			empty.textContent = this._message;
			Object.assign(empty.style, { margin: '0', color: '#666', fontSize: '12px' });
			list.append(empty);
			return;
		}

		this._items.forEach((item, index) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'ck ck-mention-suggestions__item';
			button.setAttribute('role', 'option');
			button.setAttribute('aria-label', mentionLabel(item));
			const customContent = renderMentionItem(this._itemRenderer, item);
			if (customContent) button.replaceChildren(customContent);
			else button.textContent = item.description ? `${mentionLabel(item)} — ${item.description}` : mentionLabel(item);
			Object.assign(button.style, {
				minHeight: '2rem',
				padding: '0.25rem 0.45rem',
				border: '1px solid #d9d9d9',
				borderRadius: '3px',
				background: '#fff',
				textAlign: 'left',
				cursor: 'pointer',
				font: '13px/1.35 system-ui, sans-serif',
			});
			button.addEventListener('mousedown', event => event.preventDefault());
			button.addEventListener('click', event => {
				event.preventDefault();
				this._selectedIndex = index;
				this.fire('execute', item);
			});
			list.append(button);
		});
		this._syncSelectionHighlight();
	}

	private _syncSelectionHighlight(): void {
		const list = this._list;
		if (!list) return;
		const buttons = [...list.querySelectorAll<HTMLButtonElement>('.ck-mention-suggestions__item')];
		buttons.forEach((button, index) => {
			const selected = index === this._selectedIndex;
			button.setAttribute('aria-selected', String(selected));
			button.style.background = selected ? '#e6f0ff' : '#fff';
			button.style.borderColor = selected ? '#99c2ff' : '#d9d9d9';
		});
		buttons[this._selectedIndex]?.scrollIntoView({ block: 'nearest' });
	}
}

function renderMentionItem(renderer: ItemRenderer | null, item: NormalizedMention): HTMLElement | Text | null {
	if (!renderer) return null;
	try {
		const rendered = renderer(item);
		if (rendered instanceof HTMLElement) return rendered;
		if (typeof rendered === 'string') return document.createTextNode(rendered);
	} catch {
		return null;
	}
	return null;
}
