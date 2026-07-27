// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';
import EmojiPickerView from './emojipickerview.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7.2 8.1h.01M12.8 8.1h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M7.5 12.2c.8.9 1.7 1.3 2.5 1.3s1.7-.4 2.5-1.3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

/** Toolbar dialog hosting the searchable emoji picker. */
export default class EmojiDialogView extends View {
	readonly picker: EmojiPickerView;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private readonly _onDocumentMouseDown = (event: Event): void => {
		if (!this.isOpen() || !this.element) return;
		const target = event.target;
		if (target instanceof Node && this.element.contains(target)) return;
		this.close();
	};

	constructor(locale: Locale | undefined) {
		super();
		this.picker = new EmojiPickerView(locale);
		this.registerChild(this.picker);
		this.set({ locale, label: 'Emoji', isEnabled: true });
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		if (typeof document !== 'undefined') {
			document.addEventListener('mousedown', this._onDocumentMouseDown, true);
		}
		this.picker.setQuery('');
		this.picker.focus();
	}

	close(): void {
		this._setPanelOpen(false);
		if (typeof document !== 'undefined') {
			document.removeEventListener('mousedown', this._onDocumentMouseDown, true);
		}
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	override destroy(): void {
		if (typeof document !== 'undefined') {
			document.removeEventListener('mousedown', this._onDocumentMouseDown, true);
		}
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-emoji-dialog';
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
		button.setAttribute('aria-label', 'Emoji');
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel('Emoji')}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-emoji-dialog__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			width: '16rem',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		this.picker.render();
		if (this.picker.element) panel.append(this.picker.element);
		host.append(button, panel);

		this._button = button;
		this._panel = panel;
		this._syncEnabled();
		return host;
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
}
