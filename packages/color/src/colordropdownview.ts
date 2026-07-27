// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import type { ColorDropdownOption } from './coloroptions.js';

export interface ColorDropdownViewOptions {
	readonly allowCustomColor?: boolean;
}

/** Compact native palette select plus optional custom color input. */
export default class ColorDropdownView extends View {
	private readonly _options: ColorDropdownOption[];
	private readonly _allowCustomColor: boolean;
	private _select: HTMLSelectElement | null = null;
	private _colorInput: HTMLInputElement | null = null;

	constructor(
		locale: Locale | undefined,
		options: ColorDropdownOption[],
		viewOptions: ColorDropdownViewOptions = {},
	) {
		super();
		this._options = options;
		this._allowCustomColor = viewOptions.allowCustomColor ?? false;
		this.set({
			locale,
			label: '',
			value: '',
			isEnabled: true,
			class: '',
		});
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._select?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = `ck ck-color-dropdown ${String(this.get('class') ?? '')}`.trim();
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			gap: '0.2rem',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-color-dropdown__select';
		select.setAttribute('aria-label', translate(this, String(this.get('label') ?? '')));
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '2rem',
			maxWidth: '8.5rem',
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
			opt.value = option.model ?? '';
			opt.textContent = translate(this, option.title);
			select.appendChild(opt);
		}

		select.addEventListener('change', () => {
			const value = select.value || null;
			this.set('value', select.value, { silent: true });
			this.fire('execute', value);
		});

		this._select = select;
		host.appendChild(select);

		if (this._allowCustomColor) {
			const input = document.createElement('input');
			input.type = 'color';
			input.value = '#000000';
			input.className = 'ck ck-color-dropdown__custom';
			input.setAttribute(
				'aria-label',
				`${translate(this, String(this.get('label') ?? 'Color'))} ${translate(this, 'Custom Color')}`,
			);
			Object.assign(input.style, {
				boxSizing: 'border-box',
				width: '2rem',
				height: '2rem',
				padding: '0',
				border: '1px solid #ccced1',
				borderRadius: '2px',
				background: '#fff',
			});
			input.addEventListener('change', () => {
				this.set('value', input.value, { silent: true });
				this.fire('execute', input.value);
				this._syncValue();
			});
			this._colorInput = input;
			host.appendChild(input);
		}

		this._syncValue();
		this._syncEnabled();
		return host;
	}

	private _syncValue(): void {
		if (!this._select) return;
		const next = String(this.get('value') ?? '');
		const hasOption = [...this._select.options].some(option => option.value === next);
		this._select.value = hasOption ? next : '';
		if (this._colorInput && /^#[0-9a-f]{6}$/i.test(next)) this._colorInput.value = next;
	}

	private _syncEnabled(): void {
		const disabled = !this.get('isEnabled');
		for (const element of [this._select, this._colorInput]) {
			if (!element) continue;
			element.disabled = disabled;
			if (disabled) element.setAttribute('aria-disabled', 'true');
			else element.removeAttribute('aria-disabled');
		}
	}
}
