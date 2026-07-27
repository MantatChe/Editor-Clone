// SPDX-License-Identifier: MIT

import { uid, type Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';
import type { ImageAltTextCommandValue } from './imagealttextcommand.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect x="3" y="4" width="14" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6 14h8M7.5 11h5M8 8h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const BUTTON_LABEL = 'Image text alternative';

export interface ImageAltDialogExecuteValue {
	readonly alt: string;
}

/** Compact toolbar dialog for editing image alternative text. */
export default class ImageAltDialogView extends View {
	private readonly _id = `editor-image-alt-dialog-${uid()}`;
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;
	private _altInput: HTMLInputElement | null = null;
	private _warning: HTMLElement | null = null;
	private _warnOnMissing = false;
	private readonly _onDocumentMouseDown = (event: Event): void => {
		if (!this.isOpen() || !this.element) return;
		const target = event.target;
		if (target instanceof Node && this.element.contains(target)) return;
		if (target instanceof Node && this._panel?.contains(target)) return;
		this.close();
	};

	constructor(locale: Locale | undefined) {
		super();
		this.set({
			locale,
			label: BUTTON_LABEL,
			isEnabled: false,
			value: { alt: '', missing: false } satisfies ImageAltTextCommandValue,
		});
		this.on('change:isEnabled', () => this._syncEnabled());
		this.on('change:value', () => this._syncValue());
	}

	setWarnOnMissing(enabled: boolean): void {
		this._warnOnMissing = enabled;
		this._syncValue();
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
		this._syncValue();
		this._altInput?.focus();
		this._altInput?.select();
	}

	close(): void {
		this._setPanelOpen(false);
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	override destroy(): void {
		if (typeof document !== 'undefined') {
			document.removeEventListener('mousedown', this._onDocumentMouseDown, true);
		}
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-image-alt-dialog';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			boxSizing: 'border-box',
			width: '2rem',
			height: '2rem',
			flexShrink: '0',
		});

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck ck-button';
		button.setAttribute('aria-label', BUTTON_LABEL);
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel(BUTTON_LABEL)}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});
		button.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar' && event.key !== 'ArrowDown')
				return;
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (event.key === 'ArrowDown' || !this.isOpen()) this.open();
			else this.close();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-image-alt-dialog__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			gridTemplateColumns: 'auto minmax(12rem, 18rem)',
			gap: '0.35rem 0.5rem',
			alignItems: 'center',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const altLabel = document.createElement('label');
		altLabel.textContent = 'Alt text';
		const alt = document.createElement('input');
		alt.id = `${this._id}-alt`;
		altLabel.htmlFor = alt.id;
		alt.type = 'text';
		alt.placeholder = 'Describe the image';
		alt.setAttribute('aria-label', BUTTON_LABEL);
		Object.assign(alt.style, { width: '100%', height: '1.8rem', boxSizing: 'border-box' });
		alt.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				this._apply();
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
			}
		});

		const warning = document.createElement('p');
		warning.textContent = 'Alt text is missing.';
		warning.setAttribute('role', 'status');
		Object.assign(warning.style, {
			gridColumn: '1 / span 2',
			margin: '0',
			color: '#b71c1c',
			fontSize: '12px',
			display: 'none',
		});

		const actions = document.createElement('span');
		actions.style.gridColumn = '1 / span 2';
		actions.style.display = 'inline-flex';
		actions.style.gap = '0.35rem';
		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply';
		apply.setAttribute('aria-label', 'Apply image text alternative');
		apply.addEventListener('click', event => {
			event.preventDefault();
			this._apply();
		});
		const clear = document.createElement('button');
		clear.type = 'button';
		clear.textContent = 'Clear';
		clear.setAttribute('aria-label', 'Clear image text alternative');
		clear.addEventListener('click', event => {
			event.preventDefault();
			this.fire('execute', { alt: '' } satisfies ImageAltDialogExecuteValue);
			this.close();
		});
		actions.append(apply, clear);

		panel.append(altLabel, alt, warning, actions);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._altInput = alt;
		this._warning = warning;
		this._syncEnabled();
		this._syncValue();
		return host;
	}

	private _apply(): void {
		const alt = this._altInput?.value ?? '';
		this.fire('execute', { alt } satisfies ImageAltDialogExecuteValue);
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
		const value = this.get('value') as ImageAltTextCommandValue | undefined;
		if (this._altInput) this._altInput.value = value?.alt ?? '';
		const showWarning = Boolean(this._warnOnMissing && value?.missing);
		if (this._warning) this._warning.style.display = showWarning ? 'block' : 'none';
		if (this._button) {
			const state = describeAltState(value, showWarning);
			this._button.style.outline = showWarning ? '2px solid #e53935' : '';
			this._button.title = state.title;
			this._button.setAttribute('aria-label', state.ariaLabel);
			this._button.dataset.altState = state.dataState;
		}
	}

	private _setPanelOpen(isOpen: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
		if (typeof document !== 'undefined') {
			if (isOpen) document.addEventListener('mousedown', this._onDocumentMouseDown, true);
			else document.removeEventListener('mousedown', this._onDocumentMouseDown, true);
		}
	}
}

function describeAltState(
	value: ImageAltTextCommandValue | undefined,
	showWarning: boolean,
): { ariaLabel: string; title: string; dataState: string } {
	if (showWarning || value?.missing) {
		return {
			ariaLabel: `${BUTTON_LABEL}: missing`,
			title: 'Image text alternative is missing',
			dataState: 'missing',
		};
	}
	if ((value?.alt ?? '').trim()) {
		return {
			ariaLabel: `${BUTTON_LABEL}: present`,
			title: 'Image text alternative present',
			dataState: 'present',
		};
	}
	return {
		ariaLabel: `${BUTTON_LABEL}: empty`,
		title: BUTTON_LABEL,
		dataState: 'empty',
	};
}
