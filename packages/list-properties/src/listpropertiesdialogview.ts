// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';
import {
	MAX_LIST_START,
	MIN_LIST_START,
	normalizeListStart,
	normalizeListStartForStyle,
	type ListPropertiesValue,
} from './listpropertiesconfig.js';
import {
	DECIMAL_LIST_STYLE,
	LOWER_LATIN_LIST_STYLE,
	LOWER_ROMAN_LIST_STYLE,
	UPPER_LATIN_LIST_STYLE,
	UPPER_ROMAN_LIST_STYLE,
} from './constants.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M4 5h2v5M4 10h3M4 14h3l-3 3h3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 6h5M10 10h5M10 15h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M17 6v8m0 0-2-2m2 2 2-2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Compact toolbar popover for numbered-list start/reversed properties. */
export default class ListPropertiesDialogView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _startInput: HTMLInputElement | null = null;
	private _reversedInput: HTMLInputElement | null = null;
	private _startValidation: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'List properties', isEnabled: false, value: { start: null, reversed: false } });
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:value', () => this._syncValue());
	}

	override focus(): void {
		this._button?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-list-properties-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			boxSizing: 'border-box',
			width: '2rem',
			height: '2rem',
			flexShrink: '0',
			margin: '0',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button';
		button.setAttribute('aria-label', String(this.get('label') ?? 'List properties'));
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel('List properties')}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			this._togglePanel();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-list-properties-dialog__panel';
		panel.hidden = true;
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '20',
			display: 'none',
			gridTemplateColumns: 'auto auto',
			rowGap: '0.35rem',
			columnGap: '0.75rem',
			alignItems: 'center',
			padding: '0.5rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const startLabel = document.createElement('label');
		startLabel.textContent = 'Start at';
		const start = document.createElement('input');
		start.type = 'text';
		start.min = String(MIN_LIST_START);
		start.max = '9999';
		start.step = '1';
		start.inputMode = 'text';
		start.pattern = '[0-9A-Za-z]*';
		start.setAttribute('aria-label', 'List start number');
		Object.assign(start.style, {
			width: '4.5rem',
			height: '1.75rem',
			boxSizing: 'border-box',
			outlineOffset: '2px',
		});
		start.addEventListener('input', () => this._clearStartValidation());

		const reversedLabel = document.createElement('label');
		reversedLabel.textContent = 'Reversed';
		const reversed = document.createElement('input');
		reversed.type = 'checkbox';
		reversed.setAttribute('aria-label', 'Reversed list');

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply';
		apply.setAttribute('aria-label', 'Apply list properties');
		Object.assign(apply.style, { gridColumn: '1 / span 2', height: '1.85rem' });
		apply.addEventListener('click', event => {
			event.preventDefault();
			const value = this.get('value') as (ListPropertiesValue & { readonly style?: unknown }) | undefined;
			const startValue = readValidatedStartInput(start.value, value?.style);
			if (startValue.status === 'invalid') {
				this._showStartValidation(startValue.message);
				return;
			}
			this.fire('execute', {
				start: startValue.status === 'empty' ? undefined : startValue.value,
				clearStart: startValue.status === 'empty',
				reversed: reversed.checked,
			});
			panel.hidden = true;
		});

		const validation = document.createElement('div');
		validation.hidden = true;
		validation.setAttribute('role', 'alert');
		validation.setAttribute('aria-live', 'polite');
		Object.assign(validation.style, {
			gridColumn: '1 / span 2',
			color: '#b42318',
			fontSize: '12px',
			lineHeight: '1.25',
			maxWidth: '14rem',
		});

		panel.append(startLabel, start, reversedLabel, reversed, validation, apply);
		host.append(button, panel);

		this._button = button;
		this._panel = panel;
		this._startInput = start;
		this._reversedInput = reversed;
		this._startValidation = validation;
		this._syncValue();
		this._syncEnabled();
		return host;
	}

	private _togglePanel(): void {
		if (!this._panel) return;
		const nextOpen = this._panel.hidden;
		this._setPanelOpen(nextOpen);
		if (nextOpen) {
			this._syncValue();
			this._startInput?.focus();
		}
	}

	private _syncEnabled(): void {
		if (!this._button) return;
		const enabled = Boolean(this.get('isEnabled'));
		this._button.disabled = !enabled;
		this._button.style.opacity = enabled ? '1' : '0.55';
		this._button.style.cursor = enabled ? 'pointer' : 'default';
		if (enabled) this._button.removeAttribute('aria-disabled');
		else this._button.setAttribute('aria-disabled', 'true');
		if (!enabled) this._setPanelOpen(false);
	}

	private _syncValue(): void {
		const value = this.get('value') as ListPropertiesValue | undefined;
		if (this._startInput) this._startInput.value = value?.start !== null && value?.start !== undefined ? String(value.start) : '';
		if (this._reversedInput) this._reversedInput.checked = Boolean(value?.reversed);
		this._clearStartValidation();
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
		if (!isOpen) this._clearStartValidation();
	}

	private _showStartValidation(message: string): void {
		if (!this._startValidation || !this._startInput) return;
		this._startValidation.textContent = message;
		this._startValidation.hidden = false;
		this._startInput.setAttribute('aria-invalid', 'true');
		this._startInput.focus();
	}

	private _clearStartValidation(): void {
		if (this._startValidation) {
			this._startValidation.textContent = '';
			this._startValidation.hidden = true;
		}
		this._startInput?.removeAttribute('aria-invalid');
	}
}

type ValidatedStartInput =
	| { readonly status: 'empty' }
	| { readonly status: 'valid'; readonly value: number | string }
	| { readonly status: 'invalid'; readonly message: string };

function readValidatedStartInput(raw: string, selectedStyle: unknown): ValidatedStartInput {
	const text = raw.trim();
	if (!text) return { status: 'empty' };
	const start = normalizeListStart(text);
	if (start !== null) return { status: 'valid', value: start };
	if (canBeNumberedMarkerStart(text, selectedStyle)) return { status: 'valid', value: text };
	return {
		status: 'invalid',
		message: `Enter a whole number between ${MIN_LIST_START} and ${MAX_LIST_START}, or a marker value matching the selected list style.`,
	};
}

function canBeNumberedMarkerStart(value: string, selectedStyle: unknown): boolean {
	if (typeof selectedStyle !== 'string' || selectedStyle === DECIMAL_LIST_STYLE) return false;
	return [UPPER_ROMAN_LIST_STYLE, LOWER_ROMAN_LIST_STYLE, UPPER_LATIN_LIST_STYLE, LOWER_LATIN_LIST_STYLE].some(
		style => selectedStyle === style && normalizeListStartForStyle(value, style) !== null,
	);
}
