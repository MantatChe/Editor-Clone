// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BalloonPanelView, ToolbarView, type ToolbarItem } from '@editor-clone/ui';
import { getSelectedWidgetElement, isWidgetModelElement } from './modelutils.js';

export interface WidgetToolbarDefinition {
	readonly modelNames: readonly string[];
	readonly items: readonly ToolbarItem[];
	readonly label?: string;
}

export interface WidgetToolbarTarget {
	readonly element: model.Element;
	readonly toolbar: string;
}

/** Registry/host for selected-widget contextual toolbars. */
export default class WidgetToolbarRepository extends Plugin {
	static override readonly pluginName = 'WidgetToolbarRepository';

	private readonly _definitions = new Map<string, WidgetToolbarDefinition>();
	private readonly _toolbarView = new ToolbarView();
	private readonly _panelView = new BalloonPanelView();
	private _current: WidgetToolbarTarget | null = null;

	override init(): void {
		this.listenTo(this.editor.model.selection, 'change:range', () => this.refresh());
		this.listenTo(this.editor.model, 'change:data', () => this.refresh());
		this.listenTo(this.editor, 'change:isReadOnly', () => this.refresh());
	}

	override destroy(): void {
		this._toolbarView.destroy();
		this._panelView.destroy();
		this._definitions.clear();
		this._current = null;
		super.destroy();
	}

	register(name: string, definition: WidgetToolbarDefinition): void {
		this._definitions.set(name, definition);
	}

	unregister(name: string): void {
		this._definitions.delete(name);
		if (this._current?.toolbar === name) this.close();
	}

	refresh(): WidgetToolbarTarget | null {
		if (this.editor.isReadOnly) {
			this.close();
			return null;
		}
		const selected = getSelectedWidgetElement(this.editor.model.selection, this.editor.model.schema);
		const match = selected ? this._matchDefinition(selected) : null;
		if (!match) {
			this.close();
			return null;
		}
		this._current = { element: selected!, toolbar: match[0] };
		this._toolbarView.set({ label: match[1].label ?? 'Widget toolbar' });
		this._toolbarView.setItems(match[1].items);
		return this._current;
	}

	openIn(container: HTMLElement, anchor: DOMRectReadOnly): void {
		if (!this._current) this.refresh();
		if (!this._current) return;
		if (!this._panelView.isRendered) this._panelView.render();
		if (!this._toolbarView.isRendered) this._toolbarView.render();
		if (this._toolbarView.element && this._panelView.element && !this._toolbarView.element.parentNode) {
			this._panelView.element.appendChild(this._toolbarView.element);
		}
		if (this._panelView.element && !this._panelView.element.parentNode)
			container.appendChild(this._panelView.element);
		this._panelView.open({
			rect: anchor,
			containerRect: container.getBoundingClientRect(),
			viewportWidth: globalThis.innerWidth || 1024,
			viewportHeight: globalThis.innerHeight || 768,
			containerScrollLeft: container.scrollLeft,
			containerScrollTop: container.scrollTop,
			closeWhenAnchorOutsideContainer: true,
		});
	}

	close(): void {
		this._panelView.close();
		this._current = null;
	}

	get currentTarget(): WidgetToolbarTarget | null {
		return this._current;
	}

	private _matchDefinition(element: model.Element): [string, WidgetToolbarDefinition] | null {
		if (!isWidgetModelElement(this.editor.model.schema, element)) return null;
		for (const entry of this._definitions) {
			if (entry[1].modelNames.includes(element.name)) return entry;
		}
		return null;
	}
}
