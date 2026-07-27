// SPDX-License-Identifier: MIT

import { EditorCloneError, getEnvKeystroke } from '@editor-clone/utils';
import type { Locale } from '@editor-clone/utils';
import View from './view.js';
import Template from './template.js';
import IconView from './iconview.js';
import { defaultTooltipManager } from './tooltipmanager.js';
import { DEFAULT_THEME_TOKENS, themeVar } from './theme.js';

export type ButtonType = 'button' | 'submit';
export type ButtonTooltip = boolean | string;

/**
 * Generic toolbar button with label, icon, and keyboard shortcut hints.
 *
 * Accessible name comes from visible label text or `aria-label`.
 *
 * Positioned tooltip UI (`TooltipManager`, `aria-describedby`, hover/focus display)
 * is deferred to P0-S12 — see walking-skeleton §P0-S12 UI wiring.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/button/
 */
export default class ButtonView extends View {
	readonly iconView: IconView;
	private _syncScheduled = false;

	constructor(locale?: Locale) {
		super();
		this.iconView = new IconView();
		this.registerChild(this.iconView);

		this.set({
			label: '',
			tooltip: false as boolean | string,
			icon: '',
			keystroke: '',
			isVisible: true,
			isEnabled: true,
			isToggleable: false,
			isOn: false,
			withText: false,
			role: undefined as string | undefined,
			class: '',
			type: 'button' as ButtonType,
			locale,
		});

		const bind = Template.bind(this);
		this.template = new Template({
			tag: 'button',
			attributes: {
				class: [
					'ck',
					'ck-button',
					bind.to('class'),
					bind.to('isOn', value => (value ? 'ck-button--on' : '')),
					bind.to('withText', value => (value ? 'ck-button--with-text' : '')),
				],
				type: bind.to('type'),
				role: bind.to('role', value => (value ? String(value) : null)),
				'data-editor-clone-keystroke': bind.to('keystroke', value =>
					value ? getEnvKeystroke(String(value)) : null,
				),
			},
			children: [
				{
					tag: 'span',
					attributes: { class: 'ck ck-button__icon' },
					children: [],
				},
				{
					tag: 'span',
					attributes: { class: 'ck ck-button__label' },
					children: [{ text: bind.to('label') }],
				},
			],
			on: {
				// Keep the editable DOM selection when focus moves to the toolbar.
				// @see https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/
				mousedown: event => this.onMouseDown(event),
				click: event => this.onClick(event),
				keydown: event => this.onKeyDown(event as KeyboardEvent),
			},
		});

		for (const prop of [
			'icon',
			'isEnabled',
			'isVisible',
			'label',
			'withText',
			'isToggleable',
			'isOn',
			'keystroke',
			'tooltip',
			'role',
		]) {
			this.on(`change:${prop}`, () => this._scheduleSyncDomState());
		}
	}

	override render(): void {
		super.render();
		if (!this.element) return;

		const icon = String(this.get('icon') ?? '');
		const withText = Boolean(this.get('withText'));
		const label = String(this.get('label') ?? '');
		if (icon && !withText && !label) {
			throw new EditorCloneError('ui:button-missing-accessible-name');
		}

		const iconHost = this.element.querySelector('.ck-button__icon');
		if (iconHost) {
			this.iconView.render();
			if (this.iconView.element) iconHost.appendChild(this.iconView.element);
		}

		this._syncDomState();
	}

	/**
	 * Updates the tooltip of an existing toolbar button instance.
	 *
	 * The rendered native title, managed tooltip content, and ARIA relationship
	 * are synchronized by the same observable path as initial configuration.
	 */
	setTooltip(tooltip: ButtonTooltip): this {
		this.set('tooltip', tooltip);
		return this;
	}

	protected onMouseDown(event: Event): void {
		event.preventDefault();
	}

	protected onClick(event: Event): void {
		if (!this.get('isEnabled')) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		this.fire('execute');
	}

	protected onKeyDown(event: KeyboardEvent): void {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		if (!this.get('isEnabled')) {
			event.preventDefault();
			return;
		}
		if (event.key === ' ') event.preventDefault();
		this.onClick(event);
	}

	private _scheduleSyncDomState(): void {
		if (this._syncScheduled) return;
		this._syncScheduled = true;
		queueMicrotask(() => {
			this._syncScheduled = false;
			this._syncDomState();
		});
	}

	private _syncDomState(): void {
		if (!this.element) return;

		const label = String(this.get('label') ?? '');
		const withText = Boolean(this.get('withText'));
		const isToggleable = Boolean(this.get('isToggleable'));
		const isOn = Boolean(this.get('isOn'));
		const isEnabled = Boolean(this.get('isEnabled'));
		const isVisible = Boolean(this.get('isVisible'));
		const keystroke = String(this.get('keystroke') ?? '');
		const name = buttonFormFieldName(label);

		this.iconView.set('content', String(this.get('icon') ?? ''));
		this._syncDefaultStyles(withText);
		this.element.classList.toggle('ck-button--on', isOn && isEnabled);
		if (name) this.element.setAttribute('name', name);
		else this.element.removeAttribute('name');

		if (withText) {
			this.element.removeAttribute('aria-label');
			const labelEl = this.element.querySelector('.ck-button__label');
			labelEl?.removeAttribute('aria-hidden');
		} else {
			if (label) this.element.setAttribute('aria-label', iconOnlyAccessibleLabel(label, keystroke));
			else this.element.removeAttribute('aria-label');
			const labelEl = this.element.querySelector('.ck-button__label');
			labelEl?.setAttribute('aria-hidden', 'true');
		}

		this._syncAriaToggleState(isToggleable, isOn);

		if (keystroke) {
			this.element.setAttribute('aria-keyshortcuts', getEnvKeystroke(keystroke));
		} else {
			this.element.removeAttribute('aria-keyshortcuts');
		}

		if (this.element instanceof HTMLButtonElement) this.element.disabled = !isEnabled;
		if (isEnabled) {
			this.element.removeAttribute('aria-disabled');
			this.element.removeAttribute('tabindex');
		} else {
			this.element.setAttribute('aria-disabled', 'true');
			this.element.setAttribute('tabindex', '-1');
		}

		if (isVisible) this.element.removeAttribute('hidden');
		else this.element.setAttribute('hidden', '');

		const tooltip = this.get('tooltip');
		if (tooltip) {
			defaultTooltipManager.attach(this.element, tooltip === true ? true : String(tooltip));
			if (typeof tooltip === 'string' && tooltip.trim()) this.element.setAttribute('title', tooltip.trim());
			else this.element.removeAttribute('title');
		} else {
			defaultTooltipManager.detach(this.element);
			this.element.removeAttribute('title');
		}
	}


	private _syncAriaToggleState(isToggleable: boolean, isOn: boolean): void {
		if (!this.element) return;
		const explicitRole = (this.element.getAttribute('role') ?? '').trim().toLowerCase();
		if (roleUsesAriaChecked(explicitRole)) {
			this.element.setAttribute('aria-checked', String(isOn));
			this.element.removeAttribute('aria-pressed');
			return;
		}
		if (isToggleable || explicitRole === 'button') {
			this.element.setAttribute('aria-pressed', String(isOn));
			this.element.removeAttribute('aria-checked');
			return;
		}
		this.element.removeAttribute('aria-pressed');
		this.element.removeAttribute('aria-checked');
	}

	private _syncDefaultStyles(withText: boolean): void {
		if (!this.element) return;
		const isOn = Boolean(this.get('isOn'));
		const isEnabled = Boolean(this.get('isEnabled'));
		const isVisuallyOn = isOn && isEnabled;
		const borderColor = isVisuallyOn ? DEFAULT_THEME_TOKENS.buttonOnBorder : DEFAULT_THEME_TOKENS.buttonBorder;
		const backgroundColor = isVisuallyOn ? DEFAULT_THEME_TOKENS.buttonOnBackground : DEFAULT_THEME_TOKENS.buttonBackground;

		Object.assign(this.element.style, {
			display: 'inline-flex',
			alignItems: 'center',
			justifyContent: 'center',
			gap: withText ? '0.35rem' : '0',
			boxSizing: 'border-box',
			minWidth: '2rem',
			width: withText ? 'auto' : '2rem',
			height: '2rem',
			padding: withText ? '0 0.5rem' : '0',
			margin: '0',
			border: `${isVisuallyOn ? '2px' : '1px'} solid ${borderColor}`,
			borderRadius: '2px',
			background: backgroundColor,
			boxShadow: isVisuallyOn ? `inset 0 0 0 1px ${borderColor}` : 'none',
			color: themeVar('buttonText'),
			font: 'inherit',
			fontSize: '14px',
			lineHeight: '1',
			verticalAlign: 'middle',
			cursor: isEnabled ? 'pointer' : 'default',
			opacity: isEnabled ? '1' : themeVar('buttonDisabledOpacity'),
		});
		this.element.style.setProperty('background', backgroundColor);
		this.element.style.setProperty('border', `${isVisuallyOn ? '2px' : '1px'} solid ${borderColor}`);
		this.element.style.setProperty('box-shadow', isVisuallyOn ? `inset 0 0 0 1px ${borderColor}` : 'none');

		const iconHost = this.element.querySelector<HTMLElement>('.ck-button__icon');
		if (iconHost) {
			Object.assign(iconHost.style, {
				display: 'inline-flex',
				alignItems: 'center',
				justifyContent: 'center',
				width: '1.125rem',
				height: '1.125rem',
				fontSize: '1.125rem',
				lineHeight: '1',
				flex: '0 0 auto',
			});
		}

		const labelEl = this.element.querySelector<HTMLElement>('.ck-button__label');
		if (labelEl) {
			Object.assign(labelEl.style, {
				display: withText ? 'inline' : 'none',
				whiteSpace: 'nowrap',
				lineHeight: '1',
			});
		}
	}
}

function roleUsesAriaChecked(role: string): boolean {
	return role === 'checkbox' || role === 'menuitemcheckbox' || role === 'switch';
}

function iconOnlyAccessibleLabel(label: string, keystroke: string): string {
	if (!keystroke) return label;
	const shortcut = getEnvKeystroke(keystroke);
	return shortcut ? `${label} - ${shortcut}` : label;
}

function buttonFormFieldName(label: string): string | null {
	const normalized = label
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return normalized ? `editor-clone-button-${normalized}` : null;
}
