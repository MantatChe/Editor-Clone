// SPDX-License-Identifier: MIT

import { uid, type Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import { normalizeHtmlEmbedContent } from './embedutils.js';

export interface HtmlEmbedDialogExecuteValue {
	readonly html: string;
}

/** Compact toolbar dialog for editing HTML embed source. */
export default class HtmlEmbedDialogView extends View {
	private readonly _id = `editor-html-embed-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _textarea: HTMLTextAreaElement | null = null;
	private _error: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'HTML embed', isEnabled: false });
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(initialValue = ''): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._clearError();
		if (this._textarea) this._textarea.value = initialValue;
		this._textarea?.focus();
	}

	close(): void {
		this._setPanelOpen(false);
		this._clearError();
	}

	override destroy(): void {
		this.close();
		super.destroy();
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-html-embed-dialog';
		Object.assign(host.style, { position: 'relative', display: 'inline-block' });

		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = 'HTML embed';
		button.className = 'ck ck-button ck-html-embed-dialog__button';
		button.setAttribute('aria-label', 'HTML embed');
		button.addEventListener('click', () => {
			if (this._panel?.hidden) this.open();
			else this.close();
		});
		this._button = button;

		const panel = document.createElement('div');
		panel.hidden = true;
		panel.className = 'ck ck-html-embed-dialog__panel';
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
		label.textContent = 'Embed HTML';
		label.style.display = 'block';
		label.style.marginBottom = '4px';

		const textarea = document.createElement('textarea');
		textarea.id = `${this._id}-html`;
		label.htmlFor = textarea.id;
		textarea.rows = 6;
		textarea.style.width = '100%';
		textarea.style.boxSizing = 'border-box';
		this._textarea = textarea;

		const actions = document.createElement('div');
		actions.style.marginTop = '8px';
		actions.style.display = 'flex';
		actions.style.gap = '8px';

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply embed HTML';
		apply.addEventListener('click', () => this._submit());

		const error = document.createElement('div');
		error.hidden = true;
		error.style.color = '#c62828';
		error.style.marginTop = '6px';
		this._error = error;

		actions.append(apply);
		panel.append(label, textarea, actions, error);
		this._panel = panel;
		host.append(button, panel);
		this._syncEnabled();
		return host;
	}

	private _submit(): void {
		const html = normalizeHtmlEmbedContent(this._textarea?.value ?? '');
		if (!html) {
			this._showError('Embed HTML cannot be empty.');
			return;
		}
		this.fire('execute', { html } satisfies HtmlEmbedDialogExecuteValue);
		this.close();
	}

	private _syncEnabled(): void {
		const enabled = this.get('isEnabled') === true;
		if (this._button) this._button.disabled = !enabled;
	}

	private _setPanelOpen(open: boolean): void {
		if (!this._panel) return;
		const wasOpen = !this._panel.hidden;
		if (wasOpen === open) return;
		this._panel.hidden = !open;
		this.fire(open ? 'open' : 'close');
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
