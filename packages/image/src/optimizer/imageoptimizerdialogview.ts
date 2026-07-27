// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import {
	View,
	applyCompactToolbarButtonStyles,
	createVisuallyHiddenButtonLabel,
	styleToolbarButtonIcon,
} from '@editor-clone/ui';
import type { ImageOptimizerAction } from './imageoptimizertypes.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M4 6h12v8H4z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 9l2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export interface ImageOptimizerDialogExecuteValue {
	readonly action: ImageOptimizerAction;
}

const ACTIONS: ReadonlyArray<{ readonly action: ImageOptimizerAction; readonly label: string }> = [
	{ action: 'crop', label: 'Crop image' },
	{ action: 'rotate', label: 'Rotate image' },
	{ action: 'flip', label: 'Flip image' },
	{ action: 'mirror', label: 'Mirror image' },
];

/** Compact toolbar balloon for invoking image optimizer hooks. */
export default class ImageOptimizerDialogView extends View {
	private _button: HTMLButtonElement | null = null;
	private _panel: HTMLElement | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Image optimizer', isEnabled: false });
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._button?.focus();
	}

	open(): void {
		if (!this.element) this.render();
		this._setPanelOpen(true);
	}

	close(): void {
		this._setPanelOpen(false);
	}

	isOpen(): boolean {
		return this._panel ? !this._panel.hidden : false;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-image-optimizer-dialog';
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
		button.setAttribute('aria-label', 'Image optimizer');
		button.innerHTML = `<span class="ck ck-button__icon">${ICON}</span>${createVisuallyHiddenButtonLabel('Image optimizer')}`;
		applyCompactToolbarButtonStyles(button);
		styleToolbarButtonIcon(button);
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			if (!this.get('isEnabled')) return;
			if (this.isOpen()) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-image-optimizer-dialog__panel';
		panel.setAttribute('data-editor-clone-image-optimizer-panel', 'true');
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			zIndex: '30',
			display: 'none',
			minWidth: '10rem',
			padding: '0.45rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});

		const list = document.createElement('div');
		Object.assign(list.style, { display: 'grid', gap: '0.25rem' });
		for (const { action, label } of ACTIONS) {
			const item = document.createElement('button');
			item.type = 'button';
			item.textContent = label.replace(' image', '');
			item.setAttribute('aria-label', label);
			applyCompactToolbarButtonStyles(item);
			Object.assign(item.style, { width: '100%', textAlign: 'left' });
			item.addEventListener('click', () => {
				this.fire('execute', { action } satisfies ImageOptimizerDialogExecuteValue);
				this.close();
			});
			list.append(item);
		}
		panel.append(list);
		host.append(button, panel);
		this._button = button;
		this._panel = panel;
		this._syncEnabled();
		return host;
	}

	private _setPanelOpen(open: boolean): void {
		if (!this._panel) return;
		this._panel.hidden = !open;
		this._panel.style.display = open ? 'block' : 'none';
	}

	private _syncEnabled(): void {
		if (!this._button) return;
		const enabled = Boolean(this.get('isEnabled'));
		this._button.disabled = !enabled;
		this._button.style.opacity = enabled ? '1' : '0.55';
		this._button.style.cursor = enabled ? 'pointer' : 'default';
		if (!enabled) this.close();
	}
}
