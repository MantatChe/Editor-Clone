// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import { normalizeFontSize } from './fontutils.js';

export const FONT_SIZE_UNITS = ['px', 'pt', 'em', 'rem', '%'] as const;
export type FontSizeUnit = (typeof FONT_SIZE_UNITS)[number];

export interface FontSizeInputViewOptions {
	readonly defaultUnit?: FontSizeUnit;
	readonly commitOnBlur?: boolean;
}

/**
 * Editable font-size control. It accepts CSS font sizes and expands a bare
 * positive number with the integration's configured default unit.
 */
export default class FontSizeInputView extends View {
	private readonly _defaultUnit: FontSizeUnit;
	private readonly _commitOnBlur: boolean;
	private _input: HTMLInputElement | null = null;
	private _draftDirty = false;

	constructor(locale?: Locale, options: FontSizeInputViewOptions = {}) {
		super();
		this._defaultUnit = normalizeFontSizeUnit(options.defaultUnit);
		this._commitOnBlur = options.commitOnBlur !== false;
		this.set({
			locale,
			label: 'Font size',
			value: '',
			isEnabled: true,
			class: '',
		});
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:label', () => this._syncLabel());
	}

	get defaultUnit(): FontSizeUnit {
		return this._defaultUnit;
	}

	override focus(): void {
		this._input?.focus();
	}

	/** Commits the current draft, returning whether it was accepted. */
	commit(): boolean {
		const input = this._input;
		if (!input || input.disabled) return false;
		const raw = input.value.trim();
		if (!raw) {
			this._draftDirty = false;
			input.value = '';
			input.setAttribute('aria-invalid', 'false');
			this.fire('execute', null);
			return true;
		}

		const normalized = normalizeFontSizeInput(raw, this._defaultUnit);
		if (!normalized) {
			input.setAttribute('aria-invalid', 'true');
			this.fire('invalid', raw);
			return false;
		}

		this._draftDirty = false;
		input.value = normalized;
		input.setAttribute('aria-invalid', 'false');
		this.set('value', normalized, { silent: true });
		this.fire('execute', normalized);
		return true;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = `ck ck-font-size-input ${String(this.get('class') ?? '')}`.trim();
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const input = document.createElement('input');
		input.type = 'text';
		input.inputMode = 'decimal';
		input.autocomplete = 'off';
		input.spellcheck = false;
		input.className = 'ck ck-font-size-input__control';
		input.setAttribute('aria-invalid', 'false');
		input.setAttribute('data-editor-clone-default-unit', this._defaultUnit);
		Object.assign(input.style, {
			boxSizing: 'border-box',
			width: '5.5rem',
			height: '2rem',
			border: '1px solid #ccced1',
			borderRadius: '2px',
			background: '#fff',
			color: '#222',
			font: 'inherit',
			fontSize: '14px',
			lineHeight: '1',
			padding: '0 0.45rem',
		});

		input.addEventListener('input', () => {
			this._draftDirty = true;
			input.setAttribute('aria-invalid', 'false');
		});
		input.addEventListener('change', () => {
			this.commit();
		});
		input.addEventListener('blur', () => {
			if (this._commitOnBlur && this._draftDirty) this.commit();
		});
		input.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				this.commit();
			} else if (event.key === 'Escape') {
				event.preventDefault();
				this._draftDirty = false;
				this._syncValue(true);
				input.setAttribute('aria-invalid', 'false');
			}
		});

		this._input = input;
		host.appendChild(input);
		this._syncLabel();
		this._syncValue(true);
		this._syncEnabled();
		return host;
	}

	private _syncLabel(): void {
		this._input?.setAttribute(
			'aria-label',
			translate(this, String(this.get('label') ?? 'Font size')),
		);
	}

	private _syncValue(force = false): void {
		if (!this._input) return;
		if (!force && this._draftDirty && this._input.ownerDocument.activeElement === this._input) return;
		this._draftDirty = false;
		this._input.value = typeof this.get('value') === 'string' ? String(this.get('value')) : '';
		this._input.setAttribute('aria-invalid', 'false');
	}

	private _syncEnabled(): void {
		if (!this._input) return;
		this._input.disabled = !this.get('isEnabled');
		if (this._input.disabled) this._input.setAttribute('aria-disabled', 'true');
		else this._input.removeAttribute('aria-disabled');
	}
}

export function normalizeFontSizeInput(
	value: unknown,
	defaultUnit: unknown = 'px',
): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().toLowerCase();
	if (!trimmed) return null;
	const expanded = /^\d+(?:\.\d+)?$/.test(trimmed)
		? `${trimmed}${normalizeFontSizeUnit(defaultUnit)}`
		: trimmed;
	return normalizeFontSize(expanded);
}

export function normalizeFontSizeUnit(value: unknown): FontSizeUnit {
	if (typeof value !== 'string') return 'px';
	const normalized = value.trim().toLowerCase();
	return (FONT_SIZE_UNITS as readonly string[]).includes(normalized)
		? (normalized as FontSizeUnit)
		: 'px';
}
