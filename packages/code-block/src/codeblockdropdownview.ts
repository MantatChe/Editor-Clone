// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import type { CodeBlockLanguageOption } from './codeblockconfig.js';
import { DEFAULT_CODE_BLOCK_LANGUAGE } from './constants.js';

/** Compact native select for code block language selection. */
export default class CodeBlockDropdownView extends View {
	private readonly _options: readonly CodeBlockLanguageOption[];
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined, options: readonly CodeBlockLanguageOption[]) {
		super();
		this._options = options;
		this.set({
			locale,
			label: 'Code block language',
			value: DEFAULT_CODE_BLOCK_LANGUAGE,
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
		host.className = 'ck ck-code-block-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-code-block-dropdown__select';
		select.setAttribute('aria-label', translate(this, String(this.get('label') ?? 'Code block language')));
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

		for (const option of this._options) {
			const opt = document.createElement('option');
			opt.value = option.language;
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
		const next = String(this.get('value') ?? DEFAULT_CODE_BLOCK_LANGUAGE);
		const hasOption = [...this._select.options].some(option => option.value === next);
		this._select.value = hasOption ? next : DEFAULT_CODE_BLOCK_LANGUAGE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}
