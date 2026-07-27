// SPDX-License-Identifier: MIT

import { uid, type Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import type { NormalizedMathEditorConfig } from './mathconfig.js';
import { normalizeMathDisplay, normalizeMathSource, type MathDisplayMode } from './mathutils.js';

export interface MathDialogExecuteValue {
	readonly source: string;
	readonly display: MathDisplayMode;
}

/** Compact toolbar dialog for inserting or editing TeX source. */
export default class MathDialogView extends View {
	private readonly _id = `editor-math-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _textarea: HTMLTextAreaElement | null = null;
	private _displaySelect: HTMLSelectElement | null = null;
	private _error: HTMLElement | null = null;
	private readonly _options: NormalizedMathEditorConfig;

	constructor(
		locale: Locale | undefined,
		options: NormalizedMathEditorConfig = {
			placeholder: 'E=mc^2',
			defaultDisplay: 'inline',
			buttonLabel: 'Math',
		},
	) {
		super();
		this._options = options;
		this.set({ locale, label: options.buttonLabel, isEnabled: false, value: null });
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:value', () => this._syncValue());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._clearError();
		this._syncValue();
		this._textarea?.focus();
		this._textarea?.select();
	}

	close(): void {
		this._setPanelOpen(false);
		this._clearError();
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-math-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			height: '2rem',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = this._options.buttonLabel;
		button.className = 'ck ck-button ck-math-dialog__button';
		button.setAttribute('aria-label', this._options.buttonLabel);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this._panel && !this._panel.hidden) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.hidden = true;
		panel.className = 'ck ck-math-dialog__panel';
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'auto minmax(14rem, 20rem)',
			gap: '0.4rem 0.5rem',
			alignItems: 'start',
			padding: '0.6rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const sourceLabel = document.createElement('label');
		sourceLabel.textContent = 'TeX';
		const textarea = document.createElement('textarea');
		textarea.id = `${this._id}-source`;
		sourceLabel.htmlFor = textarea.id;
		textarea.rows = 4;
		textarea.placeholder = this._options.placeholder;
		textarea.setAttribute('aria-label', 'TeX source');
		Object.assign(textarea.style, { width: '100%', boxSizing: 'border-box', fontFamily: 'monospace' });
		textarea.addEventListener('keydown', event => {
			if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
				event.preventDefault();
				this._apply();
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		const displayLabel = document.createElement('label');
		displayLabel.textContent = 'Mode';
		const displaySelect = document.createElement('select');
		displaySelect.id = `${this._id}-display`;
		displayLabel.htmlFor = displaySelect.id;
		displaySelect.setAttribute('aria-label', 'Formula display mode');
		for (const [value, text] of [
			['inline', 'Inline'],
			['block', 'Block'],
		] as const) {
			const option = document.createElement('option');
			option.value = value;
			option.textContent = text;
			displaySelect.append(option);
		}

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply formula';
		apply.setAttribute('aria-label', 'Apply formula');
		apply.style.gridColumn = '1 / span 2';
		apply.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});

		const error = document.createElement('div');
		error.hidden = true;
		error.style.color = '#c62828';
		error.style.gridColumn = '1 / span 2';

		panel.append(sourceLabel, textarea, displayLabel, displaySelect, apply, error);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._textarea = textarea;
		this._displaySelect = displaySelect;
		this._error = error;
		this._syncEnabled();
		this._syncValue();
		return host;
	}

	private _apply(): void {
		const source = normalizeMathSource(this._textarea?.value ?? '');
		if (!source) {
			this._showError('TeX source cannot be empty.');
			return;
		}
		this.fire('execute', {
			source,
			display: normalizeMathDisplay(this._displaySelect?.value),
		} satisfies MathDialogExecuteValue);
		this.close();
	}

	private _syncEnabled(): void {
		if (!this._button) return;
		const enabled = Boolean(this.get('isEnabled'));
		this._button.disabled = !enabled;
		this._button.style.opacity = enabled ? '1' : '0.55';
		this._button.style.cursor = enabled ? 'pointer' : 'default';
		if (!enabled && !this._panelHasFocus()) this.close();
	}

	private _panelHasFocus(): boolean {
		if (!this._panel || this._panel.hidden) return false;
		const active = typeof document !== 'undefined' ? document.activeElement : null;
		return !!active && this._panel.contains(active);
	}

	private _syncValue(): void {
		const value = this.get('value') as { source?: unknown; display?: unknown } | null | undefined;
		if (this._textarea) this._textarea.value = typeof value?.source === 'string' ? value.source : '';
		if (this._displaySelect) {
			this._displaySelect.value =
				value?.display === undefined
					? this._options.defaultDisplay
					: normalizeMathDisplay(value.display);
		}
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
	}

	private _showError(message: string): void {
		if (!this._error) return;
		this._error.hidden = false;
		this._error.textContent = message;
	}

	private _clearError(): void {
		if (!this._error) return;
		this._error.hidden = true;
		this._error.textContent = '';
	}
}
