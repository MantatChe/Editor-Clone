// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';

/** Compact toolbar input for document-title metadata. */
export default class DocumentTitleInputView extends View {
	private _input: HTMLInputElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Document title', value: '', isEnabled: true });
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._input?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-document-title';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
		});

		const input = document.createElement('input');
		input.className = 'ck ck-document-title__input';
		input.type = 'text';
		input.placeholder = 'Untitled document';
		input.setAttribute('aria-label', String(this.get('label') ?? 'Document title'));
		Object.assign(input.style, {
			boxSizing: 'border-box',
			height: '2rem',
			width: '12rem',
			border: '1px solid #ccced1',
			borderRadius: '2px',
			background: '#fff',
			color: '#222',
			font: 'inherit',
			fontSize: '14px',
			lineHeight: '1',
			padding: '0 0.45rem',
		});

		input.addEventListener('input', () => this.fire('execute', input.value));
		input.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				this.fire('execute', input.value);
			}
		});

		this._input = input;
		host.appendChild(input);
		this._syncValue();
		this._syncEnabled();
		return host;
	}

	private _syncValue(): void {
		if (!this._input) return;
		const value = String(this.get('value') ?? '');
		if (this._input.value !== value) this._input.value = value;
	}

	private _syncEnabled(): void {
		if (!this._input) return;
		this._input.disabled = !this.get('isEnabled');
		if (this._input.disabled) this._input.setAttribute('aria-disabled', 'true');
		else this._input.removeAttribute('aria-disabled');
	}
}
