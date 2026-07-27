// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import {
	normalizeRichCardDescription,
	normalizeRichCardImage,
	normalizeRichCardProvider,
	normalizeRichCardTitle,
	normalizeRichCardUrl,
} from './richcardutils.js';

export interface RichEmbedCardDialogExecuteValue {
	readonly url: string;
	readonly title: string | null;
	readonly description: string | null;
	readonly image: string | null;
	readonly provider: string | null;
	readonly forceCard: true;
}

/** Compact toolbar dialog for inserting rich embed card metadata. */
export default class RichEmbedCardDialogView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _urlInput: HTMLInputElement | null = null;
	private _titleInput: HTMLInputElement | null = null;
	private _descriptionInput: HTMLInputElement | null = null;
	private _imageInput: HTMLInputElement | null = null;
	private _providerInput: HTMLInputElement | null = null;
	private _error: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Rich embed card', isEnabled: false, value: null });
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:value', () => this._syncValue());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._clearError();
		this._syncValue();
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
		host.className = 'ck ck-rich-embed-card-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			height: '2rem',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button ck-rich-embed-card-dialog__button';
		button.textContent = 'Card';
		button.setAttribute('aria-label', 'Rich embed card');
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.hidden = true;
		panel.className = 'ck ck-rich-embed-card-dialog__panel';
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'auto minmax(18rem, 26rem)',
			gap: '0.4rem 0.5rem',
			alignItems: 'center',
			padding: '0.6rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		this._urlInput = this._appendInput(panel, 'URL', 'Rich card URL', 'https://example.test/article');
		this._titleInput = this._appendInput(panel, 'Title', 'Rich card title', 'Article title');
		this._descriptionInput = this._appendInput(panel, 'Description', 'Rich card description', 'Short summary');
		this._imageInput = this._appendInput(panel, 'Image', 'Rich card image URL', 'https://example.test/card.jpg');
		this._providerInput = this._appendInput(panel, 'Provider', 'Rich card provider', 'Example');

		for (const input of [
			this._urlInput,
			this._titleInput,
			this._descriptionInput,
			this._imageInput,
			this._providerInput,
		] as HTMLInputElement[]) {
			input.addEventListener('keydown', event => {
				if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
					event.preventDefault();
					this._apply();
				}
				if (event.key === 'Escape') {
					event.preventDefault();
					this.close();
				}
			});
		}

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply card';
		apply.setAttribute('aria-label', 'Apply rich embed card');
		apply.style.gridColumn = '1 / span 2';
		apply.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});

		const error = document.createElement('div');
		error.hidden = true;
		error.style.color = '#c62828';
		error.style.gridColumn = '1 / span 2';
		this._error = error;

		panel.append(apply, error);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._syncEnabled();
		this._syncValue();
		return host;
	}

	private _appendInput(
		panel: HTMLElement,
		labelText: string,
		ariaLabel: string,
		placeholder: string,
	): HTMLInputElement {
		const label = document.createElement('label');
		label.textContent = labelText;
		const input = document.createElement('input');
		input.type = labelText === 'URL' || labelText === 'Image' ? 'url' : 'text';
		input.placeholder = placeholder;
		input.setAttribute('aria-label', ariaLabel);
		Object.assign(input.style, { width: '100%', boxSizing: 'border-box' });
		panel.append(label, input);
		return input;
	}

	private _apply(): void {
		const url = normalizeRichCardUrl(this._urlInput?.value ?? '');
		if (!url) {
			this._showError('Enter a safe http(s) or root-relative URL.');
			return;
		}
		this.fire('execute', {
			url,
			title: normalizeRichCardTitle(this._titleInput?.value ?? ''),
			description: normalizeRichCardDescription(this._descriptionInput?.value ?? ''),
			image: normalizeRichCardImage(this._imageInput?.value ?? ''),
			provider: normalizeRichCardProvider(this._providerInput?.value ?? ''),
			forceCard: true,
		} satisfies RichEmbedCardDialogExecuteValue);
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
		const value = this.get('value') as Partial<RichEmbedCardDialogExecuteValue> | null | undefined;
		if (this._urlInput) this._urlInput.value = typeof value?.url === 'string' ? value.url : '';
		if (this._titleInput) this._titleInput.value = typeof value?.title === 'string' ? value.title : '';
		if (this._descriptionInput) {
			this._descriptionInput.value = typeof value?.description === 'string' ? value.description : '';
		}
		if (this._imageInput) this._imageInput.value = typeof value?.image === 'string' ? value.image : '';
		if (this._providerInput) this._providerInput.value = typeof value?.provider === 'string' ? value.provider : '';
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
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
