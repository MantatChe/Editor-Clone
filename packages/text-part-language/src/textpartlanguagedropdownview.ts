// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { IconView, View, translate } from '@editor-clone/ui';
import { DEFAULT_TEXT_PART_LANGUAGE_VALUE } from './constants.js';
import type { TextPartLanguageCommandValue } from './textpartlanguagecommand.js';
import type { TextPartLanguageOption } from './textpartlanguageconfig.js';

/** Compact native select for BCP-47 text language choices. */
export default class TextPartLanguageDropdownView extends View {
	private readonly _options: readonly TextPartLanguageOption[];
	private readonly _icon: IconView | null;
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined, options: readonly TextPartLanguageOption[], icon?: string | null) {
		super();
		this._options = options;
		this._icon = icon ? new IconView() : null;
		if (this._icon) {
			this._icon.set('content', icon);
			this.registerChild(this._icon);
		}
		this.set({
			locale,
			label: 'Text language',
			value: { language: null, dir: null } satisfies TextPartLanguageCommandValue,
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
		host.className = 'ck ck-text-part-language-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			gap: '0.25rem',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-text-part-language-dropdown__select';
		select.setAttribute('aria-label', translate(this, String(this.get('label') ?? 'Text language')));
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '2rem',
			maxWidth: '12rem',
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
		defaultOption.value = DEFAULT_TEXT_PART_LANGUAGE_VALUE;
		defaultOption.textContent = translate(this, 'Default language');
		select.appendChild(defaultOption);

		for (const option of this._options) {
			const item = document.createElement('option');
			item.value = option.language;
			item.textContent = translate(this, option.title);
			select.appendChild(item);
		}

		select.addEventListener('change', () => {
			this.fire('execute', select.value || null);
		});

		this._select = select;
		if (this._icon) {
			this._icon.render();
			if (this._icon.element) host.appendChild(this._icon.element);
		}
		host.appendChild(select);
		this._syncValue();
		this._syncEnabled();
		return host;
	}

	private _syncValue(): void {
		if (!this._select) return;
		const value = this.get('value') as TextPartLanguageCommandValue | undefined;
		const language = value?.language ?? DEFAULT_TEXT_PART_LANGUAGE_VALUE;
		const hasOption = [...this._select.options].some(option => option.value === language);
		this._select.value = hasOption ? language : DEFAULT_TEXT_PART_LANGUAGE_VALUE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}
