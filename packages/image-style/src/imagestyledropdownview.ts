// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import { DEFAULT_IMAGE_STYLE_VALUE } from './constants.js';
import type { ImageStyleDefinition } from './imagestyleconfig.js';

/** Compact native select for block image display presets. */
export default class ImageStyleDropdownView extends View {
	private readonly _definitions: readonly ImageStyleDefinition[];
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined, definitions: readonly ImageStyleDefinition[]) {
		super();
		this._definitions = definitions;
		this.set({ locale, label: 'Image style', value: DEFAULT_IMAGE_STYLE_VALUE, isEnabled: true });
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._select?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-image-style-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-image-style-dropdown__select';
		select.setAttribute('aria-label', String(this.get('label') ?? 'Image style'));
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '2rem',
			maxWidth: '10rem',
			border: '1px solid #ccced1',
			borderRadius: '2px',
			background: '#fff',
			color: '#222',
			font: 'inherit',
			fontSize: '14px',
			lineHeight: '1',
			padding: '0 0.35rem',
		});

		const defaultOption = document.createElement('option');
		defaultOption.value = DEFAULT_IMAGE_STYLE_VALUE;
		defaultOption.textContent = 'Default';
		select.appendChild(defaultOption);

		for (const definition of this._definitions) {
			const opt = document.createElement('option');
			opt.value = definition.name;
			opt.textContent = definition.title;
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
		const next = String(this.get('value') ?? DEFAULT_IMAGE_STYLE_VALUE);
		const hasOption = [...this._select.options].some(option => option.value === next);
		this._select.value = hasOption ? next : DEFAULT_IMAGE_STYLE_VALUE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}
