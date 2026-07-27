// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import {
	View,
	translate,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';
import type { SpecialCharacterSet } from './charactersets.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M4 6h12M4 10h12M4 14h8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M13.5 13.5 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const SPECIAL_CHARACTERS_PANEL_Z_INDEX = '90';

/** Toolbar dialog with categorized special character grids. */
export default class SpecialCharactersDialogView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _categorySelect: HTMLSelectElement | null = null;
	private _grid: HTMLElement | null = null;
	private _characterLabel: HTMLElement | null = null;
	private _sets: readonly SpecialCharacterSet[] = [];
	private readonly _buttonLabel: string;
	private readonly _showIcon: boolean;
	private _positionListenersActive = false;
	private readonly _boundPositionPanel = (): void => this._positionPanel();

	constructor(locale: Locale | undefined, options: { readonly buttonLabel?: string; readonly showIcon?: boolean } = {}) {
		super();
		this._buttonLabel = options.buttonLabel?.trim() || translate(locale, 'Special characters');
		this._showIcon = options.showIcon !== false;
		this.set({ locale, label: this._buttonLabel, isEnabled: true });
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	setCharacterSets(sets: readonly SpecialCharacterSet[]): void {
		this._sets = sets;
		this._syncCategories();
		this._renderGrid(this._sets[0]?.id ?? '');
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._positionPanel();
		this._attachPositionListeners();
		this._categorySelect?.focus();
	}

	close(): void {
		this._setPanelOpen(false);
		this._detachPositionListeners();
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	override destroy(): void {
		this._detachPositionListeners();
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-special-characters-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			width: this._showIcon ? '2rem' : 'auto',
			height: '2rem',
			flexShrink: '0',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button';
		button.setAttribute('aria-label', this._buttonLabel);
		if (this._showIcon) {
			button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel(
				this._buttonLabel,
			)}`;
		} else {
			const label = document.createElement('span');
			label.className = 'ck ck-button__label';
			label.textContent = this._buttonLabel;
			button.append(label);
		}
		applyCompactToolbarButtonStyles(button);
		if (this._showIcon) {
			styleToolbarButtonIcon(button);
		} else {
			Object.assign(button.style, {
				width: 'auto',
				minWidth: '2rem',
				padding: '0 0.55rem',
				whiteSpace: 'nowrap',
			});
		}
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-special-characters-dialog__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'fixed',
			top: '0',
			left: '0',
			display: 'none',
			width: '16rem',
			maxWidth: 'calc(100vw - 1rem)',
			maxHeight: 'min(70vh, 24rem)',
			overflowY: 'auto',
			overflowX: 'hidden',
			boxSizing: 'border-box',
			scrollbarGutter: 'stable',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
			zIndex: SPECIAL_CHARACTERS_PANEL_Z_INDEX,
		});

		const heading = document.createElement('h2');
		heading.className = 'ck ck-special-characters-dialog__heading';
		heading.textContent = this._buttonLabel;
		Object.assign(heading.style, {
			margin: '0 0 0.5rem',
			font: '600 14px/1.25 system-ui, sans-serif',
		});

		const categoryLabel = document.createElement('label');
		categoryLabel.textContent = translate(this, 'Category');
		categoryLabel.style.display = 'block';
		categoryLabel.style.marginBottom = '0.25rem';

		const categorySelect = document.createElement('select');
		categorySelect.setAttribute('aria-label', translate(this, 'Special character category'));
		Object.assign(categorySelect.style, {
			width: '100%',
			height: '1.8rem',
			marginBottom: '0.5rem',
			boxSizing: 'border-box',
		});
		categorySelect.addEventListener('change', () => {
			this._renderGrid(categorySelect.value);
		});

		const grid = document.createElement('div');
		grid.className = 'ck ck-special-characters-dialog__grid';
		Object.assign(grid.style, {
			display: 'grid',
			gridTemplateColumns: 'repeat(auto-fit, minmax(2rem, 1fr))',
			gap: '0.25rem',
			paddingRight: '0.25rem',
			paddingBottom: '0.25rem',
			boxSizing: 'border-box',
		});

		const characterLabel = document.createElement('div');
		characterLabel.className = 'ck ck-special-characters-dialog__character-label';
		characterLabel.setAttribute('aria-live', 'polite');
		Object.assign(characterLabel.style, {
			minHeight: '1.25rem',
			marginTop: '0.45rem',
			color: '#4f4f4f',
			fontSize: '12px',
		});

		panel.append(heading, categoryLabel, categorySelect, grid, characterLabel);
		host.append(button, panel);

		this._button = button;
		this._panel = panel;
		this._categorySelect = categorySelect;
		this._grid = grid;
		this._characterLabel = characterLabel;
		this._syncEnabled();
		this._syncCategories();
		this._renderGrid(this._sets[0]?.id ?? '');
		return host;
	}

	private _syncCategories(): void {
		const select = this._categorySelect;
		if (!select) return;
		select.innerHTML = '';
		for (const set of this._sets) {
			const option = document.createElement('option');
			option.value = set.id;
			option.textContent = set.title;
			select.append(option);
		}
	}

	private _renderGrid(setId: string): void {
		const grid = this._grid;
		if (!grid) return;
		grid.innerHTML = '';
		const set = this._sets.find(entry => entry.id === setId) ?? this._sets[0];
		if (!set) return;

		for (const character of set.characters) {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = character;
			button.setAttribute('aria-label', translate(this, 'Insert %0', [character]));
			Object.assign(button.style, {
				height: '2rem',
				minWidth: '2rem',
				boxSizing: 'border-box',
				overflow: 'visible',
				whiteSpace: 'nowrap',
				border: '1px solid #d9d9d9',
				borderRadius: '2px',
				background: '#fff',
				cursor: 'pointer',
				fontSize: '16px',
				lineHeight: '1',
			});
			button.addEventListener('click', event => {
				event.preventDefault();
				this.fire('insert', character);
				queueMicrotask(() => {
					if (!this.isOpen() || !button.isConnected) return;
					button.focus({ preventScroll: true });
				});
			});
			button.addEventListener('focus', () => this._setCharacterLabel(character));
			button.addEventListener('mouseenter', () => this._setCharacterLabel(character));
			button.addEventListener('mouseleave', () => {
				if (document.activeElement !== button) this._setCharacterLabel('');
			});
			grid.append(button);
		}
		this._setCharacterLabel('');
	}

	private _setCharacterLabel(character: string): void {
		if (!this._characterLabel) return;
		this._characterLabel.textContent = character ? translate(this, 'Character: %0', [character]) : '';
	}

	private _syncEnabled(): void {
		if (!this._button) return;
		const enabled = Boolean(this.get('isEnabled'));
		this._button.disabled = !enabled;
		this._button.style.opacity = enabled ? '1' : '0.55';
		this._button.style.cursor = enabled ? 'pointer' : 'default';
		if (!enabled) this.close();
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'block' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
	}

	private _positionPanel(): void {
		if (!this._panel || !this._button) return;
		const rect = this._button.getBoundingClientRect();
		const viewportWidth = document.documentElement?.clientWidth || window.innerWidth || 1024;
		const viewportHeight = document.documentElement?.clientHeight || window.innerHeight || 768;
		const gap = 2;
		const panelWidth = this._panel.offsetWidth || 256;
		const panelHeight = this._panel.offsetHeight || 384;
		const left = Math.max(0, Math.min(rect.left, viewportWidth - panelWidth - gap));
		const top = Math.max(0, Math.min(rect.bottom + gap, viewportHeight - panelHeight - gap));
		this._panel.style.left = `${left}px`;
		this._panel.style.top = `${top}px`;
	}

	private _attachPositionListeners(): void {
		if (this._positionListenersActive) return;
		this._positionListenersActive = true;
		window.addEventListener('resize', this._boundPositionPanel);
		window.addEventListener('scroll', this._boundPositionPanel, true);
	}

	private _detachPositionListeners(): void {
		if (!this._positionListenersActive) return;
		this._positionListenersActive = false;
		window.removeEventListener('resize', this._boundPositionPanel);
		window.removeEventListener('scroll', this._boundPositionPanel, true);
	}
}
