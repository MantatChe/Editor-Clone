// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import { DEFAULT_LINE_HEIGHT_VALUE } from './constants.js';
import type { LineHeightOption } from './lineheightconfig.js';

/** Compact native select for block line-height presets. */
export default class LineHeightDropdownView extends View {
	private readonly _options: readonly LineHeightOption[];
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined, options: readonly LineHeightOption[]) {
		super();
		this._options = options;
		this.set({ locale, label: 'Line height', value: DEFAULT_LINE_HEIGHT_VALUE, isEnabled: true });
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._select?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-line-height-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-line-height-dropdown__select';
		select.setAttribute('aria-label', translate(this, String(this.get('label') ?? 'Line height')));
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '2rem',
			maxWidth: '8rem',
			border: '1px solid #ccced1',
			borderRadius: '2px',
			background: '#fff',
			color: '#222',
			font: 'inherit',
			fontSize: '14px',
			lineHeight: '1',
			padding: '0 0.35rem',
		});

		for (const option of this._options) {
			const opt = document.createElement('option');
			opt.value = option.value;
			opt.textContent = translate(this, option.label);
			select.appendChild(opt);
		}

		select.addEventListener('change', () => {
			this.set('value', select.value, { silent: true });
			this.fire('execute', select.value);
		});

		this._select = select;
		host.appendChild(select);
		this._syncValue();
		this._syncEnabled();
		return host;
	}

	private _syncValue(): void {
		if (!this._select) return;
		const next = String(this.get('value') ?? DEFAULT_LINE_HEIGHT_VALUE);
		const hasOption = [...this._select.options].some(option => option.value === next);
		this._select.value = hasOption ? next : DEFAULT_LINE_HEIGHT_VALUE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}
