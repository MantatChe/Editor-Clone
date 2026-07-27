// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M8.2 6.2l1-1a3.1 3.1 0 0 1 4.4 4.4l-2 2a3.1 3.1 0 0 1-4.1.25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M11.8 13.8l-1 1a3.1 3.1 0 0 1-4.4-4.4l2-2a3.1 3.1 0 0 1 4.1-.25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

export interface ImageLinkDialogExecuteValue {
	readonly href: string;
}

/** Compact toolbar balloon for linking a selected block image. */
export default class ImageLinkDialogView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _urlInput: HTMLInputElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Image link', isEnabled: false, value: null as string | null });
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
		this._urlInput?.focus();
		this._urlInput?.select();
	}

	close(): void {
		this._setPanelOpen(false);
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-image-link-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			boxSizing: 'border-box',
			width: '2rem',
			height: '2rem',
			flexShrink: '0',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button';
		button.setAttribute('aria-label', 'Image link');
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel('Image link')}`;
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
		panel.className = 'ck ck-image-link-dialog__panel';
		panel.setAttribute('data-editor-clone-image-link-balloon', 'true');
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			minWidth: '16rem',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const url = document.createElement('input');
		url.type = 'url';
		url.placeholder = 'https://example.com';
		url.setAttribute('aria-label', 'Image link URL');
		Object.assign(url.style, { width: '100%', height: '1.8rem', boxSizing: 'border-box' });
		url.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				this._apply();
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		const actions = document.createElement('div');
		Object.assign(actions.style, {
			display: 'flex',
			gap: '0.35rem',
			justifyContent: 'flex-end',
			marginTop: '0.45rem',
		});

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply image link';
		apply.setAttribute('aria-label', 'Apply image link');
		applyCompactToolbarButtonStyles(apply);
		apply.addEventListener('click', () => this._apply());

		const unlink = document.createElement('button');
		unlink.type = 'button';
		unlink.textContent = 'Remove link';
		unlink.setAttribute('aria-label', 'Remove image link');
		applyCompactToolbarButtonStyles(unlink);
		unlink.addEventListener('click', () => {
			this.fire('unlink');
			this.close();
		});

		actions.append(apply, unlink);
		panel.append(url, actions);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._urlInput = url;
		this._syncEnabled();
		this._syncValue();
		return host;
	}

	private _apply(): void {
		const href = this._urlInput?.value.trim() ?? '';
		this.fire('execute', { href } satisfies ImageLinkDialogExecuteValue);
		this.close();
	}

	private _setPanelOpen(open: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !open;
		this._panel.style.display = open ? 'block' : 'none';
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
		if (!this._urlInput) return;
		this._urlInput.value = String(this.get('value') ?? '');
	}
}
