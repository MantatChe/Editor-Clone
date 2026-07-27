// SPDX-License-Identifier: MIT

import { uid, type Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';
import { MEDIA_EMBED_ICON_SVG } from './mediaembedicon.js';
import { normalizeMediaUrl } from './mediaproviders.js';

export interface MediaEmbedDialogExecuteValue {
	readonly url: string;
}

/** Compact toolbar dialog for inserting a media embed from a provider URL. */
export default class MediaEmbedDialogView extends View {
	private readonly _id = `editor-media-embed-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _urlInput: HTMLInputElement | null = null;
	private _error: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Media embed', isEnabled: false });
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(initialValue = ''): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._clearError();
		if (this._urlInput) this._urlInput.value = initialValue;
		this.fire('open');
		this._urlInput?.focus();
	}

	close(): void {
		this._setPanelOpen(false);
		this._clearError();
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-media-embed-dialog';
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
		button.className = 'ck ck-button ck-media-embed-button';
		button.setAttribute('aria-label', 'Media embed');
		button.innerHTML = `<span class="ck ck-button__icon">${MEDIA_EMBED_ICON_SVG}</span>${createVisuallyHiddenButtonLabel('Media embed')}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});
		this._button = button;

		const panel = document.createElement('div');
		panel.className = 'ck ck-media-embed-dialog__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '100%',
			left: '0',
			zIndex: '1',
			minWidth: '280px',
			padding: '8px',
			background: '#fff',
			border: '1px solid #ccc',
			boxShadow: '0 2px 8px rgba(0,0,0,.12)',
		});

		const label = document.createElement('label');
		label.textContent = 'Media URL';
		label.style.display = 'block';
		label.style.marginBottom = '4px';

		const urlInput = document.createElement('input');
		urlInput.id = `${this._id}-url`;
		label.htmlFor = urlInput.id;
		urlInput.type = 'url';
		urlInput.placeholder = 'https://www.youtube.com/watch?v=…';
		urlInput.setAttribute('aria-label', 'Media URL');
		urlInput.style.width = '100%';
		urlInput.style.boxSizing = 'border-box';
		this._urlInput = urlInput;

		const actions = document.createElement('div');
		actions.style.marginTop = '8px';
		actions.style.display = 'flex';
		actions.style.gap = '8px';

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Insert media embed';
		apply.setAttribute('aria-label', 'Insert media embed');
		apply.addEventListener('click', () => this._submit());

		const error = document.createElement('div');
		error.hidden = true;
		error.style.color = '#c62828';
		error.style.marginTop = '6px';
		this._error = error;

		actions.append(apply);
		panel.append(label, urlInput, actions, error);
		this._panel = panel;
		host.append(button, panel);
		this._syncEnabled();
		return host;
	}

	private _submit(): void {
		const url = normalizeMediaUrl(this._urlInput?.value ?? '');
		if (!url) {
			this._showError('Enter a supported http(s) media URL.');
			return;
		}
		this.fire('execute', { url } satisfies MediaEmbedDialogExecuteValue);
		this.close();
	}

	private _syncEnabled(): void {
		const enabled = this.get('isEnabled') === true;
		if (this._button) this._button.disabled = !enabled;
	}

	private _setPanelOpen(open: boolean): void {
		if (this._panel) this._panel.hidden = !open;
	}

	private _showError(message: string): void {
		if (!this._error) return;
		this._error.hidden = false;
		this._error.textContent = message;
	}

	private _clearError(): void {
		if (!this._error) return;
		this._error.hidden = true;
		this._error.textContent = '';
	}
}
