// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import { loadEmojiCatalog, searchEmojis, type EmojiEntry } from './emojidata.js';

/** Searchable emoji grid used by toolbar dialog and colon-trigger balloon. */
export default class EmojiPickerView extends View {
	private _searchInput: HTMLInputElement | null = null;
	private _list: HTMLElement | null = null;
	private _results: readonly EmojiEntry[] = [];
	private _selectedIndex = 0;
	private _fullCatalogRequested = false;
	private readonly _itemButtons = new Map<string, HTMLButtonElement>();
	private _emptyElement: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, query: '', isEnabled: true });
		this.on('change:query', () => this._syncResults());
	}

	override focus(): void {
		this._searchInput?.focus();
	}

	setQuery(query: string): void {
		this.set('query', query);
	}

	getQuery(): string {
		return String(this.get('query') ?? '');
	}

	moveSelection(delta: number): void {
		if (this._results.length === 0) return;
		const next = (this._selectedIndex + delta + this._results.length) % this._results.length;
		this._selectedIndex = next;
		this._syncSelectionHighlight();
	}

	getSelectedEmoji(): EmojiEntry | null {
		return this._results[this._selectedIndex] ?? null;
	}

	insertSelected(): boolean {
		const selected = this.getSelectedEmoji();
		if (!selected) return false;
		this.fire('execute', selected.native ?? selected, selected);
		return true;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('div');
		host.className = 'ck ck-emoji-picker';
		Object.assign(host.style, {
			display: 'grid',
			gap: '0.45rem',
			boxSizing: 'border-box',
		});
		host.addEventListener('keydown', event => {
			if (event.key !== 'Tab') return;
			this._handleTabKey(event);
		});

		const search = document.createElement('input');
		search.type = 'search';
		search.placeholder = 'Search emoji';
		search.setAttribute('aria-label', 'Search emoji');
		Object.assign(search.style, {
			width: '100%',
			height: '1.8rem',
			boxSizing: 'border-box',
		});
		search.addEventListener('input', () => {
			this.set('query', search.value, { silent: true });
			this._selectedIndex = 0;
			this._syncResults();
		});
		search.addEventListener('keydown', event => {
			if (event.key === 'ArrowDown') {
				event.preventDefault();
				this.moveSelection(1);
			} else if (event.key === 'ArrowUp') {
				event.preventDefault();
				this.moveSelection(-1);
			} else if (event.key === 'Enter') {
				event.preventDefault();
				this.insertSelected();
			}
		});

		const list = document.createElement('div');
		list.className = 'ck ck-emoji-picker__list';
		list.setAttribute('role', 'listbox');
		list.setAttribute('aria-label', 'Emoji results');
		Object.assign(list.style, {
			display: 'grid',
			gridTemplateColumns: 'repeat(6, 1fr)',
			gap: '0.25rem',
			maxHeight: 'min(265px, 40vh)',
			overflowY: 'auto',
		});

		host.append(search, list);
		this._searchInput = search;
		this._list = list;
		this._syncResults();
		this._requestFullCatalog();
		return host;
	}

	private _syncResults(): void {
		const list = this._list;
		const search = this._searchInput;
		if (!list || !search) return;

		const query = String(this.get('query') ?? '');
		if (search.value !== query) search.value = query;

		this._results = searchEmojis(query);
		if (this._selectedIndex >= this._results.length) this._selectedIndex = 0;

		for (const button of this._itemButtons.values()) {
			button.hidden = true;
			button.setAttribute('aria-hidden', 'true');
			button.setAttribute('tabindex', '-1');
		}
		this._emptyElement?.remove();

		if (this._results.length === 0) {
			list.append(this._getEmptyElement());
			this.fire('layoutChanged');
			return;
		}

		this._results.forEach((entry, index) => {
			const button = this._getItemButton(entry);
			button.hidden = false;
			button.removeAttribute('aria-hidden');
			button.removeAttribute('tabindex');
			button.dataset.emojiResultIndex = String(index);
			list.append(button);
		});
		this._syncSelectionHighlight();
		this.fire('layoutChanged');
	}

	private _getEmptyElement(): HTMLElement {
		if (this._emptyElement) return this._emptyElement;
		const empty = document.createElement('p');
		empty.className = 'ck ck-emoji-picker__empty';
		empty.setAttribute('role', 'status');
		empty.textContent = 'No results found';
		Object.assign(empty.style, {
			gridColumn: '1 / -1',
			margin: '0',
			padding: '0.6rem 0.25rem',
			color: '#6b7280',
			textAlign: 'center',
		});
		this._emptyElement = empty;
		return empty;
	}

	private _getItemButton(entry: EmojiEntry): HTMLButtonElement {
		const existing = this._itemButtons.get(entry.id);
		if (existing) return existing;

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-emoji-picker__item';
		button.setAttribute('role', 'option');
		button.setAttribute('aria-label', entry.name);
		if (entry.imageUrl) {
			const image = document.createElement('img');
			image.src = entry.imageUrl;
			image.alt = entry.alt ?? entry.name;
			image.width = entry.width ?? 24;
			image.height = entry.height ?? 24;
			image.setAttribute('aria-hidden', 'true');
			Object.assign(image.style, {
				display: 'block',
				maxWidth: '100%',
				maxHeight: '100%',
				margin: 'auto',
				objectFit: 'contain',
			});
			button.append(image);
		} else {
			button.textContent = entry.native ?? '';
		}
		Object.assign(button.style, {
			height: '2rem',
			border: '1px solid #d9d9d9',
			borderRadius: '2px',
			background: '#fff',
			cursor: 'pointer',
			fontSize: '18px',
			lineHeight: '1',
		});
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			const index = Number.parseInt(button.dataset.emojiResultIndex ?? '-1', 10);
			const selected = this._results[index];
			if (!selected) return;
			this._selectedIndex = index;
			this.fire('execute', selected.native ?? selected, selected);
		});
		this._itemButtons.set(entry.id, button);
		return button;
	}

	private _requestFullCatalog(): void {
		if (this._fullCatalogRequested) return;
		this._fullCatalogRequested = true;
		void loadEmojiCatalog().then(() => this._syncResults());
	}

	private _handleTabKey(event: KeyboardEvent): void {
		const focusables = this._focusableElements();
		if (focusables.length === 0) return;
		const first = focusables[0]!;
		const last = focusables[focusables.length - 1]!;
		const active = this.element?.ownerDocument.activeElement;
		if (event.shiftKey && active === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && active === last) {
			event.preventDefault();
			first.focus();
		}
	}

	private _focusableElements(): HTMLElement[] {
		return [...(this.element?.querySelectorAll<HTMLElement>('input,button,[tabindex]:not([tabindex="-1"])') ?? [])].filter(
			element => !element.hidden && !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true',
		);
	}

	private _syncSelectionHighlight(): void {
		const list = this._list;
		if (!list) return;
		this._results.forEach((entry, index) => {
			const button = this._itemButtons.get(entry.id);
			if (!button) return;
			const selected = index === this._selectedIndex;
			button.setAttribute('aria-selected', String(selected));
			button.style.background = selected ? '#e6f0ff' : '#fff';
			button.style.borderColor = selected ? '#99c2ff' : '#d9d9d9';
		});
	}
}
