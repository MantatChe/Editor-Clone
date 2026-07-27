// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import type { BlockDirection } from './blockdirectioncommand.js';
import { DEFAULT_BLOCK_DIRECTION_VALUE } from './constants.js';

/** Accessible native selector for block writing direction. */
export default class BlockDirectionDropdownView extends View {
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({
			locale,
			label: 'Block direction',
			value: DEFAULT_BLOCK_DIRECTION_VALUE,
			isEnabled: true,
		});
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._select?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-block-direction-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-block-direction-dropdown__select';
		select.setAttribute('aria-label', translate(this, 'Block direction'));
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '2rem',
			maxWidth: '9rem',
			border: '1px solid #ccced1',
			borderRadius: '2px',
			background: '#fff',
			color: '#222',
			font: 'inherit',
			fontSize: '14px',
			lineHeight: '1',
			padding: '0 0.35rem',
		});

		for (const [value, label] of [
			['', 'Default direction'],
			['ltr', 'Left to right'],
			['rtl', 'Right to left'],
		] as const) {
			const option = document.createElement('option');
			option.value = value;
			option.textContent = translate(this, label);
			select.appendChild(option);
		}

		select.addEventListener('change', () => {
			const value = select.value === 'ltr' || select.value === 'rtl' ? select.value : null;
			this.set('value', value ?? DEFAULT_BLOCK_DIRECTION_VALUE, { silent: true });
			this.fire('execute', value satisfies BlockDirection | null);
		});

		this._select = select;
		host.appendChild(select);
		this._syncValue();
		this._syncEnabled();
		return host;
	}

	private _syncValue(): void {
		if (!this._select) return;
		const value = this.get('value');
		this._select.value = value === 'ltr' || value === 'rtl' ? value : DEFAULT_BLOCK_DIRECTION_VALUE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}
