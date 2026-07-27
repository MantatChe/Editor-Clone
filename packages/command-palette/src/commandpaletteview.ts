// SPDX-License-Identifier: MIT

import { type Locale } from '@editor-clone/utils';
import { View, applyUiLanguageAttributes, translate } from '@editor-clone/ui';
import {
	COMMAND_PALETTE_ACTION_ATTRIBUTE,
	COMMAND_PALETTE_ACTIVE_ATTRIBUTE,
	COMMAND_PALETTE_ATTRIBUTE,
	COMMAND_PALETTE_CLASS,
	DEFAULT_COMMAND_PALETTE_MAX_RESULTS,
} from './constants.js';
import { filterCommandPaletteActions } from './commandpaletteregistry.js';
import type { CommandPaletteResolvedAction, CommandPaletteSearchResult, CommandPaletteViewState } from './types.js';

/** Imperative, dependency-light command palette dialog. */
export default class CommandPaletteView extends View {
	private readonly _locale?: Locale;
	private _actions: CommandPaletteResolvedAction[] = [];
	private _results: CommandPaletteSearchResult[] = [];
	private _activeIndex = 0;
	private _maxResults = DEFAULT_COMMAND_PALETTE_MAX_RESULTS;
	private _query = '';

	constructor(locale?: Locale) {
		super();
		this._locale = locale;
		this.set({ locale });
	}

	override render(): void {
		super.render();
		this._syncList();
	}

	open(actions: readonly CommandPaletteResolvedAction[], options: { readonly maxResults?: number } = {}): void {
		this.setActions(actions);
		this._maxResults = normalizeMaxResults(options.maxResults);
		if (!this.element) this.render();
		if (!this.element) return;
		this.element.hidden = false;
		this.element.setAttribute('aria-hidden', 'false');
		this._setQuery('');
		this.focus();
	}

	close(): void {
		if (!this.element) return;
		this.element.hidden = true;
		this.element.setAttribute('aria-hidden', 'true');
		this._query = '';
	}

	setActions(actions: readonly CommandPaletteResolvedAction[]): void {
		this._actions = [...actions];
		this._refreshResults();
		this._syncList();
	}

	setQuery(query: string): void {
		this._setQuery(query);
	}

	override focus(): void {
		this.inputElement?.focus();
	}

	get isOpen(): boolean {
		return Boolean(this.element && !this.element.hidden);
	}

	get inputElement(): HTMLInputElement | null {
		return this.element?.querySelector<HTMLInputElement>('[data-editor-clone-command-palette-input="true"]') ?? null;
	}

	get state(): CommandPaletteViewState {
		return {
			query: this._query,
			activeId: this._results[this._activeIndex]?.action.id ?? null,
			resultCount: this._results.length,
		};
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('section');
		host.className = `ck ${COMMAND_PALETTE_CLASS}`;
		host.setAttribute(COMMAND_PALETTE_ATTRIBUTE, 'true');
		host.setAttribute('role', 'dialog');
		host.setAttribute('aria-modal', 'true');
		host.setAttribute('aria-label', this._t('Command palette'));
		applyUiLanguageAttributes(host, this);
		host.setAttribute('aria-hidden', 'true');
		host.hidden = true;
		host.tabIndex = -1;
		Object.assign(host.style, {
			position: 'absolute',
			zIndex: '10030',
			left: '50%',
			top: '1rem',
			transform: 'translateX(-50%)',
			width: 'min(42rem, calc(100vw - 2rem))',
			boxSizing: 'border-box',
			border: '1px solid #c4cbd4',
			borderRadius: '10px',
			background: '#fff',
			boxShadow: '0 16px 45px rgba(0, 0, 0, 0.22)',
			padding: '0.75rem',
			font: '14px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
			color: '#1f2937',
		});

		const label = document.createElement('label');
		label.textContent = this._t('Search commands');
		label.setAttribute('for', 'editor-clone-command-palette-input');
		Object.assign(label.style, {
			display: 'block',
			fontSize: '0.75rem',
			fontWeight: '600',
			letterSpacing: '0.04em',
			textTransform: 'uppercase',
			color: '#526070',
			margin: '0 0 0.35rem',
		});

		const input = document.createElement('input');
		input.id = 'editor-clone-command-palette-input';
		input.type = 'search';
		input.autocomplete = 'off';
		input.spellcheck = false;
		input.setAttribute('data-editor-clone-command-palette-input', 'true');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		input.setAttribute('aria-controls', 'editor-clone-command-palette-results');
		input.setAttribute('aria-expanded', 'true');
		input.setAttribute('placeholder', this._t('Type a command or action…'));
		Object.assign(input.style, {
			width: '100%',
			boxSizing: 'border-box',
			border: '1px solid #aeb8c5',
			borderRadius: '7px',
			padding: '0.65rem 0.75rem',
			font: 'inherit',
			fontSize: '1rem',
			outline: 'none',
		});
		input.addEventListener('input', () => this._setQuery(input.value));
		input.addEventListener('keydown', event => this._onKeyDown(event));

		const list = document.createElement('div');
		list.id = 'editor-clone-command-palette-results';
		list.setAttribute('role', 'listbox');
		list.setAttribute('aria-label', this._t('Command palette results'));
		list.setAttribute('data-editor-clone-command-palette-results', 'true');
		Object.assign(list.style, {
			display: 'grid',
			gap: '0.25rem',
			marginTop: '0.65rem',
			maxHeight: 'min(24rem, calc(100vh - 8rem))',
			overflowY: 'auto',
		});

		host.addEventListener('keydown', event => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			this.fire('escape');
		});
		host.addEventListener('mousedown', event => {
			const target = event.target as Node | null;
			if (target && target !== input) event.preventDefault();
		});

		host.append(label, input, list);
		return host;
	}

	private _setQuery(query: string): void {
		this._query = query;
		if (this.inputElement && this.inputElement.value !== query) this.inputElement.value = query;
		this._refreshResults();
		this._activeIndex = 0;
		this._syncList();
	}

	private _refreshResults(): void {
		this._results = filterCommandPaletteActions(this._actions, this._query, this._maxResults);
		if (this._activeIndex >= this._results.length) this._activeIndex = Math.max(0, this._results.length - 1);
	}

	private _syncList(): void {
		const list = this.element?.querySelector<HTMLElement>('[data-editor-clone-command-palette-results="true"]');
		if (!list) return;
		list.textContent = '';
		this.element?.setAttribute(COMMAND_PALETTE_ACTIVE_ATTRIBUTE, this._results[this._activeIndex]?.action.id ?? '');
		if (this.inputElement) {
			const activeId = this._results[this._activeIndex]?.action.id;
			if (activeId) this.inputElement.setAttribute('aria-activedescendant', domIdForAction(activeId));
			else this.inputElement.removeAttribute('aria-activedescendant');
		}
		if (this._results.length === 0) {
			const empty = document.createElement('p');
			empty.textContent = this._t('No commands found');
			empty.setAttribute('data-editor-clone-command-palette-empty', 'true');
			Object.assign(empty.style, { margin: '0', padding: '0.75rem', color: '#6b7280' });
			list.appendChild(empty);
			return;
		}

		for (let index = 0; index < this._results.length; index++) {
			const result = this._results[index]!;
			const button = document.createElement('button');
			button.type = 'button';
			button.id = domIdForAction(result.action.id);
			button.setAttribute('role', 'option');
			button.setAttribute(COMMAND_PALETTE_ACTION_ATTRIBUTE, result.action.id);
			button.setAttribute('aria-selected', String(index === this._activeIndex));
			if (!result.action.isEnabled) button.setAttribute('aria-disabled', 'true');
			button.disabled = !result.action.isEnabled;
			button.tabIndex = -1;
			button.addEventListener('mousemove', () => this._setActiveIndex(index));
			button.addEventListener('click', () => this._executeIndex(index));
			Object.assign(button.style, {
				display: 'grid',
				gridTemplateColumns: '1fr auto',
				alignItems: 'center',
				gap: '0.75rem',
				width: '100%',
				boxSizing: 'border-box',
				border: '1px solid transparent',
				borderRadius: '7px',
				background: index === this._activeIndex ? '#edf4ff' : '#fff',
				color: result.action.isEnabled ? '#1f2937' : '#7c8794',
				padding: '0.55rem 0.65rem',
				textAlign: 'left',
				font: 'inherit',
				cursor: result.action.isEnabled ? 'pointer' : 'default',
			});

			const title = document.createElement('span');
			title.textContent = result.action.label;
			title.setAttribute('data-editor-clone-command-palette-label', 'true');
			Object.assign(title.style, { fontWeight: '600' });
			const group = document.createElement('span');
			group.textContent = result.action.group;
			group.setAttribute('data-editor-clone-command-palette-group', 'true');
			Object.assign(group.style, { fontSize: '0.75rem', color: '#6b7280' });
			button.append(title, group);
			list.appendChild(button);
		}
	}

	private _setActiveIndex(index: number): void {
		if (index < 0 || index >= this._results.length || index === this._activeIndex) return;
		this._activeIndex = index;
		this._syncList();
	}

	private _onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			this._moveActive(1);
			return;
		}
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			this._moveActive(-1);
			return;
		}
		if (event.key === 'Enter') {
			event.preventDefault();
			this._executeIndex(this._activeIndex);
		}
	}

	private _moveActive(delta: number): void {
		if (this._results.length === 0) return;
		this._activeIndex = (this._activeIndex + delta + this._results.length) % this._results.length;
		this._syncList();
	}

	private _executeIndex(index: number): void {
		const action = this._results[index]?.action;
		if (!action || !action.isEnabled) return;
		this.fire('execute', action.id);
	}

	private _t(message: string): string {
		return translate(this._locale, message);
	}
}

function normalizeMaxResults(input: unknown): number {
	const value =
		typeof input === 'number' && Number.isFinite(input) ? Math.trunc(input) : DEFAULT_COMMAND_PALETTE_MAX_RESULTS;
	return Math.min(50, Math.max(1, value));
}

function domIdForAction(id: string): string {
	return `editor-clone-command-palette-action-${id.replace(/[^a-z0-9_-]+/gi, '-')}`;
}
