// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View, translate } from '@editor-clone/ui';
import { DEFAULT_STYLE_VALUE } from './constants.js';
import type { StyleDefinition } from './styleconfig.js';

/** Compact native select for named block styles. */
export default class StyleDropdownView extends View {
	private readonly _definitions: readonly StyleDefinition[];
	private _select: HTMLSelectElement | null = null;

	constructor(locale: Locale | undefined, definitions: readonly StyleDefinition[]) {
		super();
		this._definitions = definitions;
		this.set({ locale, label: 'Style', value: DEFAULT_STYLE_VALUE, isEnabled: true });
		this.on('change:value', () => this._syncValue());
		this.on('change:isEnabled', () => this._syncEnabled());
	}

	override focus(): void {
		this._select?.focus();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-style-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			alignItems: 'center',
			boxSizing: 'border-box',
			height: '2rem',
			margin: '0',
		});

		const select = document.createElement('select');
		select.className = 'ck ck-style-dropdown__select';
		select.setAttribute('aria-label', translate(this, String(this.get('label') ?? 'Style')));
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '2rem',
			maxWidth: '10rem',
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
		defaultOption.value = DEFAULT_STYLE_VALUE;
		defaultOption.textContent = translate(this, 'Default');
		select.appendChild(defaultOption);

		for (const definition of this._definitions) {
			const opt = document.createElement('option');
			opt.value = definition.name;
			opt.textContent = translate(this, definition.label);
			applyComputedStylePreview(opt, definition);
			select.appendChild(opt);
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
		const next = String(this.get('value') ?? DEFAULT_STYLE_VALUE);
		const hasOption = [...this._select.options].some(option => option.value === next);
		this._select.value = hasOption ? next : DEFAULT_STYLE_VALUE;
	}

	private _syncEnabled(): void {
		if (!this._select) return;
		this._select.disabled = !this.get('isEnabled');
		if (this._select.disabled) this._select.setAttribute('aria-disabled', 'true');
		else this._select.removeAttribute('aria-disabled');
	}
}

const PREVIEW_STYLE_PROPERTIES = [
	'color',
	'backgroundColor',
	'fontFamily',
	'fontSize',
	'fontStyle',
	'fontWeight',
	'letterSpacing',
	'textDecoration',
	'textTransform',
] as const;

/**
 * Copies a small, safe typography subset from the configured element/classes to
 * the native option. Browser integrations have been observed to return no
 * computed-style object for transient nodes, so this intentionally treats that
 * platform result as a preview miss instead of making the toolbar unusable.
 */
function applyComputedStylePreview(option: HTMLOptionElement, definition: StyleDefinition): void {
	const document = option.ownerDocument;
	const view = document.defaultView;
	if (!view || typeof view.getComputedStyle !== 'function' || !document.body) {
		option.dataset.stylePreview = 'unavailable';
		return;
	}

	const probe = document.createElement(definition.element);
	probe.dataset.ckeStylePreviewProbe = definition.name;
	probe.classList.add(...definition.classes);
	probe.textContent = definition.label;
	Object.assign(probe.style, {
		position: 'fixed',
		insetInlineStart: '-10000px',
		insetBlockStart: '0',
		visibility: 'hidden',
		pointerEvents: 'none',
	});
	document.body.appendChild(probe);

	try {
		const computed = view.getComputedStyle(probe);
		if (!computed) {
			option.dataset.stylePreview = 'unavailable';
			return;
		}

		for (const property of PREVIEW_STYLE_PROPERTIES) {
			const value = computed[property];
			if (typeof value === 'string' && value.trim()) option.style[property] = value;
		}
		option.dataset.stylePreview = 'ready';
	} catch {
		option.dataset.stylePreview = 'unavailable';
	} finally {
		probe.remove();
	}
}
