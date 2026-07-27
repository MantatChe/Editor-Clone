// SPDX-License-Identifier: MIT

import { uid, type Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import {
	normalizeAudioAssetId,
	normalizeAudioMimeType,
	normalizeAudioSource,
	normalizeAudioTitle,
} from './audioembedutils.js';

export interface AudioEmbedDialogExecuteValue {
	readonly src: string | null;
	readonly assetId: string | null;
	readonly mimeType: string | null;
	readonly title: string | null;
}

/** Compact toolbar dialog for inserting audio URLs or uploaded asset references. */
export default class AudioEmbedDialogView extends View {
	private readonly _id = `editor-audio-embed-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _srcInput: HTMLInputElement | null = null;
	private _assetInput: HTMLInputElement | null = null;
	private _mimeInput: HTMLInputElement | null = null;
	private _titleInput: HTMLInputElement | null = null;
	private _error: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Audio embed', isEnabled: false, value: null });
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
		this._srcInput?.focus();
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
		host.className = 'ck ck-audio-embed-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			height: '2rem',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button ck-audio-embed-dialog__button';
		button.textContent = 'Audio';
		button.setAttribute('aria-label', 'Audio embed');
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.hidden = true;
		panel.className = 'ck ck-audio-embed-dialog__panel';
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'auto minmax(17rem, 24rem)',
			gap: '0.4rem 0.5rem',
			alignItems: 'center',
			padding: '0.6rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		this._srcInput = this._appendInput(panel, 'Audio URL', 'Audio URL', 'https://cdn.example.test/audio.mp3');
		this._assetInput = this._appendInput(panel, 'Asset ID', 'Audio asset ID', 'asset-123');
		this._mimeInput = this._appendInput(panel, 'MIME type', 'Audio MIME type', 'audio/mpeg');
		this._titleInput = this._appendInput(panel, 'Title', 'Audio title', 'Intro track');

		for (const input of [
			this._srcInput,
			this._assetInput,
			this._mimeInput,
			this._titleInput,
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
		apply.textContent = 'Apply audio';
		apply.setAttribute('aria-label', 'Apply audio embed');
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
		input.id = `${this._id}-${normalizeLabelIdFragment(labelText)}`;
		label.htmlFor = input.id;
		input.type = labelText === 'Audio URL' ? 'url' : 'text';
		input.placeholder = placeholder;
		input.setAttribute('aria-label', ariaLabel);
		Object.assign(input.style, { width: '100%', boxSizing: 'border-box' });
		panel.append(label, input);
		return input;
	}

	private _apply(): void {
		const src = normalizeAudioSource(this._srcInput?.value ?? '');
		const assetId = normalizeAudioAssetId(this._assetInput?.value ?? '');
		if (!src && !assetId) {
			this._showError('Enter a safe http(s)/root-relative audio URL or an uploaded asset ID.');
			return;
		}
		this.fire('execute', {
			src,
			assetId,
			mimeType: normalizeAudioMimeType(this._mimeInput?.value ?? ''),
			title: normalizeAudioTitle(this._titleInput?.value ?? ''),
		} satisfies AudioEmbedDialogExecuteValue);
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
		const value = this.get('value') as Partial<AudioEmbedDialogExecuteValue> | null | undefined;
		if (this._srcInput) this._srcInput.value = typeof value?.src === 'string' ? value.src : '';
		if (this._assetInput) this._assetInput.value = typeof value?.assetId === 'string' ? value.assetId : '';
		if (this._mimeInput) this._mimeInput.value = typeof value?.mimeType === 'string' ? value.mimeType : '';
		if (this._titleInput) this._titleInput.value = typeof value?.title === 'string' ? value.title : '';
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

function normalizeLabelIdFragment(label: string): string {
	return label
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}
