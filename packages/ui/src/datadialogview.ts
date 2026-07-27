// SPDX-License-Identifier: MIT

import DialogView, { type DialogViewOptions } from './dialogview.js';
import HtmlPanelView, {
	type DialogDataApi,
	type DialogDataUpdate,
} from './htmlpanelview.js';

export interface DataDialogViewOptions<T extends object> extends DialogViewOptions {
	readonly initialData?: T;
	readonly panels?: readonly HtmlPanelView<T>[];
}

/** Dialog shell with a stable, lifecycle-safe data API for custom panels. */
export default class DataDialogView<T extends object> extends DialogView {
	private _data: T;
	private readonly _panels: HtmlPanelView<T>[] = [];
	private readonly _api: DialogDataApi<T>;

	constructor(options: DataDialogViewOptions<T> = {}) {
		super(options);
		this._data = cloneDialogData(options.initialData ?? ({} as T));
		const owner = this;
		const api: DialogDataApi<T> = {
			getData: () => owner.getData(),
			setData: (update: DialogDataUpdate<T>) => owner.setData(update),
			setField<K extends keyof T>(name: K, value: T[K]) {
				owner.setField(name, value);
			},
			submit: () => owner.submit(),
			close: () => owner.close(),
			get isOpen() {
				return owner.isOpen;
			},
		};
		this._api = Object.freeze(api);
		for (const panel of options.panels ?? []) this._panels.push(panel);
	}

	get api(): DialogDataApi<T> {
		return this._api;
	}

	getData(): T {
		return cloneDialogData(this._data);
	}

	setData(update: DialogDataUpdate<T>): void {
		const current = this.getData();
		const next =
			typeof update === 'function'
				? update(current)
				: ({ ...current, ...update } as T);
		this._data = cloneDialogData(next);
		const snapshot = this.getData();
		this.fire('change:data', snapshot);
		for (const panel of this._panels) panel.notifyData(snapshot);
	}

	setField<K extends keyof T>(name: K, value: T[K]): void {
		this.setData({ [name]: value } as unknown as Partial<T>);
	}

	submit(): void {
		this.fire('submit', this.getData());
	}

	addPanel(panel: HtmlPanelView<T>): void {
		if (this._panels.includes(panel)) return;
		this._panels.push(panel);
		if (this.isRendered) this._mountPanel(panel);
	}

	removePanel(panel: HtmlPanelView<T>, options: { readonly destroy?: boolean } = {}): boolean {
		const index = this._panels.indexOf(panel);
		if (index < 0) return false;
		this._panels.splice(index, 1);
		this.unregisterChild(panel);
		panel.element?.remove();
		if (options.destroy !== false) panel.destroy();
		return true;
	}

	override render(): void {
		if (this.isRendered) return;
		super.render();
		for (const panel of this._panels) this._mountPanel(panel);
	}

	override open(): void {
		if (!this.isRendered) this.render();
		super.open();
		const snapshot = this.getData();
		for (const panel of this._panels) panel.notifyData(snapshot);
	}

	private _mountPanel(panel: HtmlPanelView<T>): void {
		if (!this.element) return;
		panel.connect(this._api);
		this.registerChild(panel);
		if (panel.element && panel.element.parentElement !== this.element) this.element.append(panel.element);
	}
}

function cloneDialogData<T>(value: T): T {
	if (typeof structuredClone === 'function') {
		try {
			return structuredClone(value);
		} catch {
			// Fall through for application data containing non-cloneable values.
		}
	}
	if (Array.isArray(value)) return value.map(item => cloneDialogData(item)) as T;
	if (value && typeof value === 'object') {
		const prototype = Object.getPrototypeOf(value);
		if (prototype === Object.prototype || prototype === null) {
			return Object.fromEntries(
				Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, cloneDialogData(item)]),
			) as T;
		}
	}
	return value;
}
