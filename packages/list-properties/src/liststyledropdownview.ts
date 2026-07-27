// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import { DEFAULT_LIST_STYLE_VALUE } from './constants.js';
import type { ListStyleOption } from './liststyleconfig.js';

/** Compact native select for list marker styles. */
export default class ListStyleDropdownView extends View {
	private readonly _options: readonly ListStyleOption[];
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined, options: readonly ListStyleOption[]) {
		super();
		this._options = options;
		this.set({ locale, label: 'List style', value: DEFAULT_LIST_STYLE_VALUE, isEnabled: true });
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._select?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-list-style-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-list-style-dropdown__select';
		select.setAttribute('aria-label', translate(this, String(this.get('label') ?? 'List style')));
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

		appendOptions(select, this._options, this);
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
		const next = String(this.get('value') ?? DEFAULT_LIST_STYLE_VALUE);
		const hasOption = [...this._select.options].some(option => option.value === next);
		this._select.value = hasOption ? next : DEFAULT_LIST_STYLE_VALUE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}

function appendOptions(
	select: HTMLSelectElement,
	options: readonly ListStyleOption[],
	source: ListStyleDropdownView,
): void {
	const defaultOptions = options.filter(option => !option.group);
	const bulleted = options.filter(option => option.group === 'bulleted');
	const numbered = options.filter(option => option.group === 'numbered');
	for (const option of defaultOptions) appendOption(select, option, source);
	appendGroup(select, 'Bulleted', bulleted, source);
	appendGroup(select, 'Numbered', numbered, source);
}

function appendGroup(
	select: HTMLSelectElement,
	label: string,
	options: readonly ListStyleOption[],
	source: ListStyleDropdownView,
): void {
	if (options.length === 0) return;
	const group = document.createElement('optgroup');
	group.label = translate(source, label);
	for (const option of options) appendOption(group, option, source);
	select.appendChild(group);
}

function appendOption(
	parent: HTMLSelectElement | HTMLOptGroupElement,
	option: ListStyleOption,
	source: ListStyleDropdownView,
): void {
	const opt = document.createElement('option');
	opt.value = option.value;
	opt.textContent = translate(source, option.label);
	parent.appendChild(opt);
}
