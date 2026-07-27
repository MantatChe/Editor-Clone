// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import { normalizeDiagramLanguage, normalizeDiagramSource } from './diagramutils.js';

export interface DiagramDialogExecuteValue {
	readonly language: string;
	readonly source: string;
}

/** Compact toolbar dialog for inserting or editing diagram source. */
export default class DiagramDialogView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _languageSelect: HTMLSelectElement | null = null;
	private _textarea: HTMLTextAreaElement | null = null;
	private _error: HTMLElement | null = null;
	private readonly _languages: readonly string[];

	constructor(locale: Locale | undefined, languages: readonly string[] = ['mermaid']) {
		super();
		this._languages = languages.length > 0 ? languages : ['mermaid'];
		this.set({ locale, label: 'Diagram', isEnabled: false, value: null });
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
		host.className = 'ck ck-diagram-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			height: '2rem',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = 'Diagram';
		button.className = 'ck ck-button ck-diagram-dialog__button';
		button.setAttribute('aria-label', 'Diagram');
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this._panel && !this._panel.hidden) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.hidden = true;
		panel.className = 'ck ck-diagram-dialog__panel';
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'auto minmax(16rem, 24rem)',
			gap: '0.4rem 0.5rem',
			alignItems: 'start',
			padding: '0.6rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const languageLabel = document.createElement('label');
		languageLabel.textContent = 'Language';
		const languageSelect = document.createElement('select');
		languageSelect.setAttribute('aria-label', 'Diagram language');
		for (const value of this._languages) {
			const language = normalizeDiagramLanguage(value);
			const option = document.createElement('option');
			option.value = language;
			option.textContent = language;
			languageSelect.append(option);
		}

		const sourceLabel = document.createElement('label');
		sourceLabel.textContent = 'Source';
		const textarea = document.createElement('textarea');
		textarea.rows = 7;
		textarea.placeholder = 'graph TD;\nA-->B;';
		textarea.setAttribute('aria-label', 'Diagram source');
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

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply diagram';
		apply.setAttribute('aria-label', 'Apply diagram');
		apply.style.gridColumn = '1 / span 2';
		apply.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});

		const error = document.createElement('div');
		error.hidden = true;
		error.style.color = '#c62828';
		error.style.gridColumn = '1 / span 2';

		panel.append(languageLabel, languageSelect, sourceLabel, textarea, apply, error);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._languageSelect = languageSelect;
		this._textarea = textarea;
		this._error = error;
		this._syncEnabled();
		this._syncValue();
		return host;
	}

	private _apply(): void {
		const source = normalizeDiagramSource(this._textarea?.value ?? '');
		if (!source) {
			this._showError('Diagram source cannot be empty.');
			return;
		}
		this.fire('execute', {
			language: normalizeDiagramLanguage(this._languageSelect?.value),
			source,
		} satisfies DiagramDialogExecuteValue);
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
		const value = this.get('value') as { language?: unknown; source?: unknown } | null | undefined;
		const language = normalizeDiagramLanguage(value?.language ?? this._languageSelect?.value ?? this._languages[0]);
		if (this._languageSelect) ensureLanguageOption(this._languageSelect, language);
		if (this._languageSelect) this._languageSelect.value = language;
		if (this._textarea) this._textarea.value = typeof value?.source === 'string' ? value.source : '';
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

function ensureLanguageOption(select: HTMLSelectElement, language: string): void {
	for (const option of Array.from(select.options)) {
		if (option.value === language) return;
	}
	const option = document.createElement('option');
	option.value = language;
	option.textContent = language;
	select.append(option);
}
