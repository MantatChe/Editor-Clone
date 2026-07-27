// SPDX-License-Identifier: MIT

import { EditorCloneError } from '@editor-clone/utils';
import type { Locale } from '@editor-clone/utils';
import type View from './view.js';
import { bindPopupPortalEditor, type PopupContainerEditorHost } from './popupcontainer.js';

export type ComponentFactoryCallback = (locale: Locale) => View;

/**
 * Registry mapping component names to view factories for toolbar configuration.
 */
export default class ComponentFactory {
	private readonly _factories = new Map<string, ComponentFactoryCallback>();
	private readonly _createdByName = new Map<string, View[]>();
	private readonly _createdInOrder: View[] = [];
	private readonly _locale: Locale;

	constructor(locale: Locale, private readonly _editor?: PopupContainerEditorHost) {
		this._locale = locale;
	}

	add(name: string, factory: ComponentFactoryCallback): void {
		if (this._factories.has(name)) {
			throw new EditorCloneError('ui:componentfactory-name-taken', { name });
		}
		this._factories.set(name, factory);
	}

	create(name: string): View {
		const factory = this._factories.get(name);
		if (!factory) {
			throw new EditorCloneError('ui:componentfactory-name-missing', { name });
		}
		const view = factory(this._locale);
		bindPopupPortalEditor(view, this._editor);
		this._rememberCreatedView(name, view);
		return view;
	}

	has(name: string): boolean {
		return this._factories.has(name);
	}

	names(): string[] {
		return [...this._factories.keys()];
	}

	/** Return the first component instance created for a registered name, if any. */
	get(name: string): View | undefined {
		return this._createdByName.get(name)?.[0];
	}

	/**
	 * Return created component instances.
	 *
	 * With a name, returns instances for that component name in creation order.
	 * Without a name, returns every created component in global creation order.
	 */
	getAll(name?: string): readonly View[] {
		return name === undefined ? [...this._createdInOrder] : [...(this._createdByName.get(name) ?? [])];
	}

	private _rememberCreatedView(name: string, view: View): void {
		const byName = this._createdByName.get(name) ?? [];
		byName.push(view);
		this._createdByName.set(name, byName);
		this._createdInOrder.push(view);
	}
}
