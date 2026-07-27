// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import View from './view.js';

export type DialogDataUpdate<T extends object> =
	| Partial<T>
	| ((current: Readonly<T>) => T);

export interface DialogDataApi<T extends object> {
	getData(): T;
	setData(update: DialogDataUpdate<T>): void;
	setField<K extends keyof T>(name: K, value: T[K]): void;
	submit(): void;
	close(): void;
	readonly isOpen: boolean;
}

export interface HtmlPanelLifecycleContext<T extends object> {
	readonly api: DialogDataApi<T>;
	readonly element: HTMLElement;
}

export interface HtmlPanelDataContext<T extends object> extends HtmlPanelLifecycleContext<T> {
	readonly data: Readonly<T>;
}

export interface HtmlPanelViewOptions<T extends object> {
	readonly label?: string;
	readonly className?: string;
	readonly locale?: Locale;
	readonly onInit?: (context: HtmlPanelLifecycleContext<T>) => void | (() => void);
	readonly onData?: (context: HtmlPanelDataContext<T>) => void;
}

/**
 * Safe custom dialog panel host.
 *
 * Integrators build DOM with `onInit`; raw content HTML is intentionally not
 * accepted. The lifecycle receives the owning dialog's stable data API.
 */
export default class HtmlPanelView<T extends object> extends View {
	private _api: DialogDataApi<T> | null = null;
	private _cleanup: (() => void) | null = null;
	private _initialized = false;

	constructor(private readonly _options: HtmlPanelViewOptions<T> = {}) {
		super();
		this.set({
			label: _options.label ?? 'Custom dialog panel',
			locale: _options.locale,
		});
	}

	/** @internal Connects the panel to its owning dialog before rendering. */
	connect(api: DialogDataApi<T>): void {
		if (this._api && this._api !== api) {
			throw new Error('HtmlPanelView is already connected to another dialog.');
		}
		this._api = api;
		if (this.element) this._initialize();
	}

	/** @internal Delivers an immutable snapshot after dialog data changes. */
	notifyData(data: Readonly<T>): void {
		if (!this._api || !this.element || !this._initialized) return;
		this._options.onData?.({ api: this._api, element: this.element, data });
	}

	override render(): void {
		super.render();
		this._initialize();
	}

	override destroy(): void {
		this._cleanup?.();
		this._cleanup = null;
		this._initialized = false;
		this._api = null;
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('section');
		element.className = ['ck', 'ck-html-panel', this._options.className ?? ''].filter(Boolean).join(' ');
		element.setAttribute('role', 'region');
		element.setAttribute('aria-label', String(this.get('label') ?? 'Custom dialog panel'));
		return element;
	}

	private _initialize(): void {
		if (this._initialized || !this._api || !this.element) return;
		this._initialized = true;
		const cleanup = this._options.onInit?.({ api: this._api, element: this.element });
		if (typeof cleanup === 'function') this._cleanup = cleanup;
	}
}
