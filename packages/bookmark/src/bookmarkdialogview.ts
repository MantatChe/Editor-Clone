// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M6 3h8v14l-4-2.8L6 17V3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';

export interface BookmarkDialogExecuteValue {
	readonly id: string;
}

/** Compact toolbar dialog for inserting or renaming bookmarks. */
export default class BookmarkDialogView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _idInput: HTMLInputElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Bookmark', isEnabled: false, value: null });
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:value', () => this._syncValue());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._syncValue();
		this._idInput?.focus();
		this._idInput?.select();
	}

	close(): void {
		this._setPanelOpen(false);
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-bookmark-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			width: '2rem',
			height: '2rem',
			flexShrink: '0',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button';
		button.setAttribute('aria-label', 'Bookmark');
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel('Bookmark')}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this._panel && !this._panel.hidden) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-bookmark-dialog__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'auto minmax(10rem, 14rem)',
			gap: '0.35rem 0.5rem',
			alignItems: 'center',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const label = document.createElement('label');
		label.textContent = 'Name';
		const input = document.createElement('input');
		input.type = 'text';
		input.placeholder = 'section-1';
		input.setAttribute('aria-label', 'Bookmark name');
		Object.assign(input.style, { width: '100%', height: '1.8rem', boxSizing: 'border-box' });
		input.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				this._apply();
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply';
		apply.setAttribute('aria-label', 'Apply bookmark');
		apply.style.gridColumn = '1 / span 2';
		apply.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});

		panel.append(label, input, apply);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._idInput = input;
		this._syncEnabled();
		this._syncValue();
		return host;
	}

	private _apply(): void {
		const id = this._idInput?.value.trim() ?? '';
		this.fire('execute', { id } satisfies BookmarkDialogExecuteValue);
		this.close();
	}

	private _syncEnabled(): void {
		if (!this._button) return;
		const enabled = Boolean(this.get('isEnabled'));
		this._button.disabled = !enabled;
		this._button.style.opacity = enabled ? '1' : '0.55';
		this._button.style.cursor = enabled ? 'pointer' : 'default';
		if (!enabled && !this._panelHasFocus()) this.close();
	}

	private _panelHasFocus(): boolean {
		if (!this._panel || this._panel.hidden) return false;
		const active = typeof document !== 'undefined' ? document.activeElement : null;
		return !!active && this._panel.contains(active);
	}

	private _syncValue(): void {
		if (this._idInput) this._idInput.value = String(this.get('value') ?? '');
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
	}
}
