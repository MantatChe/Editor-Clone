// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import Template from './template.js';
import { themeVar } from './theme.js';
import View from './view.js';

export interface ListItemDefinition {
	readonly label: string;
	readonly value?: unknown;
	readonly role?: 'option' | 'menuitem';
	readonly isEnabled?: boolean;
	readonly isOn?: boolean;
	readonly isVisible?: boolean;
}

export default class ListItemView extends View {
	constructor(locale?: Locale, definition: ListItemDefinition = { label: '' }) {
		super();
		this.set({
			locale,
			label: definition.label,
			value: definition.value ?? definition.label,
			role: definition.role ?? 'option',
			isEnabled: definition.isEnabled ?? true,
			isOn: definition.isOn ?? false,
			isVisible: definition.isVisible ?? true,
		});
		const bind = Template.bind(this);
		this.template = new Template({
			tag: 'button',
			attributes: {
				class: ['ck', 'ck-list__item', bind.if('isOn', 'ck-list__item--active')],
				type: 'button',
				role: bind.to('role'),
				'aria-selected': bind.to('isOn', value => (value ? 'true' : 'false')),
			},
			children: [{ text: bind.to('label') }],
			on: {
				mousedown: event => event.preventDefault(),
				click: event => this._execute(event),
				keydown: event => this._handleKeydown(event as KeyboardEvent),
			},
		});
		this.on('change:isEnabled', () => this._syncDomState());
		this.on('change:isVisible', () => this._syncDomState());
	}

	override render(): void {
		super.render();
		this._syncDomState();
		if (!this.element) return;
		Object.assign(this.element.style, {
			display: 'flex',
			alignItems: 'center',
			width: '100%',
			minHeight: '1.8rem',
			padding: '0.25rem 0.5rem',
			border: '0',
			background: this.get('isOn') ? themeVar('buttonOnBackground') : 'transparent',
			textAlign: 'left',
			font: 'inherit',
			cursor: this.get('isEnabled') ? 'pointer' : 'default',
		});
		this.on('change:isOn', () => {
			if (this.element)
				this.element.style.background = this.get('isOn') ? themeVar('buttonOnBackground') : 'transparent';
		});
	}

	override focus(): void {
		if (!this.get('isEnabled') || !this.get('isVisible')) return;
		super.focus();
	}

	private _execute(event: Event): void {
		if (!this.get('isEnabled')) {
			event.preventDefault();
			return;
		}
		this.fire('execute', this.get('value'));
	}

	private _handleKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		this._execute(event);
	}

	private _syncDomState(): void {
		if (!this.element) return;
		const enabled = Boolean(this.get('isEnabled'));
		const visible = Boolean(this.get('isVisible'));
		(this.element as HTMLButtonElement).disabled = !enabled;
		this.element.setAttribute('aria-disabled', String(!enabled));
		if (visible) this.element.removeAttribute('hidden');
		else this.element.setAttribute('hidden', '');
		this.element.style.opacity = enabled ? '1' : themeVar('buttonDisabledOpacity');
		this.element.style.display = visible ? 'flex' : 'none';
	}
}
