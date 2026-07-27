// SPDX-License-Identifier: MIT

import { uid, type Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
	translate,
} from '@editor-clone/ui';
import { IMAGE_ICON_SVG } from '../imageicons.js';
import { normalizeAltText, normalizeImageSource } from '../imageutils.js';

export interface ImageInsertUrlDialogExecuteValue {
	readonly src: string;
	readonly alt?: string;
}

/** Compact toolbar dropdown for inserting an image from a validated URL. */
export default class ImageInsertUrlDialogView extends View {
	private readonly _id = `editor-image-insert-url-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _urlInput: HTMLInputElement | null = null;
	private _altInput: HTMLInputElement | null = null;
	private _error: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: translate(locale, 'Insert image via URL'), isEnabled: false });
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._clearError();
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
		const insertImageViaUrlLabel = translate(this, 'Insert image via URL');
		const insertImageFromUrlLabel = translate(this, 'Insert image from URL');
		const imageUrlLabel = translate(this, 'Image URL');
		const altTextLabel = translate(this, 'Alt text');
		const imageAltTextLabel = translate(this, 'Image alt text');
		const optionalDescriptionLabel = translate(this, 'Optional description');
		const insertLabel = translate(this, 'Insert');
		const errorLabel = translate(this, 'Enter a valid http(s), blob, data, or relative image URL.');

		const host = document.createElement('span');
		host.className = 'ck ck-image-insert-url-dialog';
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
		button.className = 'ck ck-button ck-image-button';
		button.setAttribute('aria-label', insertImageViaUrlLabel);
		button.innerHTML = `<span class="ck ck-button__icon">${IMAGE_ICON_SVG}</span>${createVisuallyHiddenButtonLabel(
			insertImageViaUrlLabel,
		)}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});
		button.addEventListener('keydown', event => {
			if (event.key !== 'ArrowDown' && event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar')
				return;
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (event.key === 'ArrowDown' || !this.isOpen()) this.open();
			else this.close();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-image-insert-url-dialog__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'auto minmax(12rem, 18rem)',
			gap: '0.5rem 0.6rem',
			alignItems: 'center',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const urlLabel = document.createElement('label');
		urlLabel.textContent = imageUrlLabel;
		const url = document.createElement('input');
		url.id = `${this._id}-url`;
		urlLabel.htmlFor = url.id;
		url.type = 'url';
		url.placeholder = 'https://example.com/image.png';
		url.setAttribute('aria-label', imageUrlLabel);
		Object.assign(url.style, {
			width: '100%',
			minHeight: '2rem',
			boxSizing: 'border-box',
			margin: '2px 0',
			padding: '0 0.45rem',
		});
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
		url.addEventListener('input', () => this._clearError());

		const altLabel = document.createElement('label');
		altLabel.textContent = altTextLabel;
		const alt = document.createElement('input');
		alt.id = `${this._id}-alt`;
		altLabel.htmlFor = alt.id;
		alt.type = 'text';
		alt.placeholder = optionalDescriptionLabel;
		alt.setAttribute('aria-label', imageAltTextLabel);
		Object.assign(alt.style, {
			width: '100%',
			minHeight: '2rem',
			boxSizing: 'border-box',
			margin: '2px 0',
			padding: '0 0.45rem',
		});
		alt.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				this._apply();
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		const error = document.createElement('p');
		error.textContent = errorLabel;
		error.setAttribute('role', 'alert');
		Object.assign(error.style, {
			gridColumn: '1 / span 2',
			margin: '0',
			color: '#b71c1c',
			fontSize: '12px',
			display: 'none',
		});

		const actions = document.createElement('span');
		actions.style.gridColumn = '1 / span 2';
		actions.style.display = 'inline-flex';
		actions.style.gap = '0.35rem';
		const insert = document.createElement('button');
		insert.type = 'button';
		insert.textContent = insertLabel;
		insert.setAttribute('aria-label', insertImageFromUrlLabel);
		insert.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});
		actions.append(insert);

		panel.append(urlLabel, url, altLabel, alt, error, actions);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._urlInput = url;
		this._altInput = alt;
		this._error = error;
		this._syncEnabled();
		return host;
	}

	private _apply(): void {
		const rawUrl = this._urlInput?.value ?? '';
		const src = normalizeImageSource(rawUrl);
		if (!src) {
			this._showError();
			return;
		}
		const alt = normalizeAltText(this._altInput?.value ?? '') ?? undefined;
		this.fire('execute', { src, alt } satisfies ImageInsertUrlDialogExecuteValue);
		if (this._urlInput) this._urlInput.value = '';
		if (this._altInput) this._altInput.value = '';
		this.close();
	}

	private _showError(): void {
		if (this._error) this._error.style.display = 'block';
	}

	private _clearError(): void {
		if (this._error) this._error.style.display = 'none';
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

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
	}
}
