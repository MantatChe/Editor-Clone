// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import { DEFAULT_MEDIA_EMBED_STYLE_VALUE } from './constants.js';
import type { MediaEmbedStyleDefinition } from './mediaembedstyleconfig.js';

/** Compact native select for media embed display presets. */
export default class MediaEmbedStyleDropdownView extends View {
	private readonly _definitions: readonly MediaEmbedStyleDefinition[];
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined, definitions: readonly MediaEmbedStyleDefinition[]) {
		super();
		this._definitions = definitions;
		this.set({ locale, label: 'Media embed style', value: DEFAULT_MEDIA_EMBED_STYLE_VALUE, isEnabled: true });
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._select?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-media-embed-style-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-media-embed-style-dropdown__select';
		select.setAttribute('aria-label', translate(this, String(this.get('label') ?? 'Media embed style')));
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '2rem',
			maxWidth: '11rem',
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
		defaultOption.value = DEFAULT_MEDIA_EMBED_STYLE_VALUE;
		defaultOption.textContent = translate(this, 'Default');
		select.appendChild(defaultOption);

		for (const definition of this._definitions) {
			const option = document.createElement('option');
			option.value = definition.name;
			option.textContent = translate(this, definition.title);
			select.appendChild(option);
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
		const next = String(this.get('value') ?? DEFAULT_MEDIA_EMBED_STYLE_VALUE);
		const hasOption = [...this._select.options].some(option => option.value === next);
		this._select.value = hasOption ? next : DEFAULT_MEDIA_EMBED_STYLE_VALUE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}
