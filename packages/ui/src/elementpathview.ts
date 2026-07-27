// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { applyUiLanguageAttributes } from './i18n/direction.js';
import { translate } from './i18n/translate.js';
import { themeVar } from './theme.js';
import View from './view.js';

export interface ElementPathItem {
	readonly name: string;
	readonly label?: string;
}

/**
 * Accessible breadcrumb-style path for the model elements surrounding a selection.
 */
export default class ElementPathView extends View {
	private readonly _items: ElementPathItem[] = [];

	constructor(locale?: Locale) {
		super();
		this.set({ locale, label: translate(locale, 'Element path') });
		this.on('change:locale', () => this._syncLanguage());
		this.on('change:label', () => this._syncLabel());
	}

	setItems(items: ReadonlyArray<ElementPathItem>): void {
		this._items.length = 0;
		this._items.push(...items);
		if (this.isRendered) this._renderItems();
	}

	override render(): void {
		if (this.isRendered) return;
		super.render();
		this._syncLanguage();
		this._syncLabel();
		this._renderItems();
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('nav');
		element.className = 'ck ck-element-path';
		element.setAttribute('role', 'navigation');
		Object.assign(element.style, {
			alignItems: 'center',
			background: themeVar('panelBackground'),
			border: `1px solid ${themeVar('panelBorder')}`,
			borderTop: '0',
			boxSizing: 'border-box',
			display: 'flex',
			flexWrap: 'wrap',
			gap: '0.25rem',
			minHeight: '2rem',
			padding: '0.25rem 0.5rem',
			width: '100%',
		});
		return element;
	}

	private _renderItems(): void {
		const element = this.element;
		if (!element) return;
		element.replaceChildren();
		element.hidden = this._items.length === 0;

		this._items.forEach((item, index) => {
			if (index > 0) {
				const separator = document.createElement('span');
				separator.className = 'ck ck-element-path__separator';
				separator.setAttribute('aria-hidden', 'true');
				separator.textContent = '›';
				element.appendChild(separator);
			}

			const button = document.createElement('button');
			const displayLabel = item.label?.trim() || humanizeElementName(item.name);
			button.type = 'button';
			button.className = 'ck ck-button ck-element-path__item';
			button.dataset.elementPathIndex = String(index);
			button.textContent = item.name;
			button.setAttribute('aria-label', translate(this, '%0 element', [displayLabel]));
			if (index === this._items.length - 1) button.setAttribute('aria-current', 'location');
			Object.assign(button.style, {
				background: 'transparent',
				border: '0',
				borderRadius: themeVar('borderRadius'),
				color: themeVar('buttonText'),
				cursor: 'pointer',
				font: 'inherit',
				padding: '0.125rem 0.25rem',
			});
			button.addEventListener('click', () => this.fire('select', { index, item }));
			element.appendChild(button);
		});
	}

	private _syncLanguage(): void {
		if (this.element) applyUiLanguageAttributes(this.element, this);
	}

	private _syncLabel(): void {
		if (!this.element) return;
		const label = String(this.get('label') ?? '').trim();
		if (label) this.element.setAttribute('aria-label', label);
		else this.element.removeAttribute('aria-label');
	}
}

function humanizeElementName(name: string): string {
	const normalized = name
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/[_-]+/g, ' ')
		.trim();
	if (!normalized) return 'Element';
	return normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase();
}
