// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';
import { isModalDialogOpen, type ComponentFactory, type ToolbarItem } from '@editor-clone/ui';
import {
	DEFAULT_FLOATING_TOOLBAR_ITEMS,
	FLOATING_TOOLBAR_UI_PLUGIN,
	FOCUS_FLOATING_TOOLBAR_KEYSTROKE,
} from './constants.js';
import FloatingToolbarView from './floatingtoolbarview.js';
import { normalizeOffset } from './positioning.js';
import type { FloatingToolbarConfig, FloatingToolbarConfigInput } from './types.js';

type EditorWithEditableUI = Editor & {
	readonly ui?: {
		readonly componentFactory?: ComponentFactory;
		readonly view?: {
			readonly element?: HTMLElement | null;
			readonly editable?: { readonly element?: HTMLElement | null } | null;
			readonly editableView?: { readonly element?: HTMLElement | null } | null;
		};
	};
};

/** Registers the selection-anchored inline floating toolbar UI. */
export default class FloatingToolbarUI extends Plugin {
	static override readonly pluginName = FLOATING_TOOLBAR_UI_PLUGIN;

	private _view: FloatingToolbarView | null = null;
	private _container: HTMLElement | null = null;
	private _mounted = false;
	private _syncScheduled = false;
	private _dismissedSelectionSignature: string | null = null;
	private readonly _onViewportChanged = (): void => this._scheduleSync();

	override init(): void {
		this.editor.config.define({
			floatingToolbar: {
				enabled: true,
				items: [...DEFAULT_FLOATING_TOOLBAR_ITEMS],
				container: null,
				offset: 8,
			} satisfies FloatingToolbarConfig,
		});

		this.editor.keystrokes.set(
			FOCUS_FLOATING_TOOLBAR_KEYSTROKE,
			(_event, cancel) => {
				if (this.editor.isReadOnly || this.editor.editing.view.isComposing || isModalDialogOpen(this._container)) {
					this._view?.close();
					return false;
				}
				this._dismissedSelectionSignature = null;
				if (!this._view?.isOpen) this._syncNow();
				if (!this._view?.isOpen) return false;
				this._view.focus();
				cancel();
				return true;
			},
			{ priority: 'high' },
		);

		this.listenTo(this.editor.editing.view, 'keydown', (evt, ...args) => {
			const event = args[0] as KeyboardEvent;
			if (event.isComposing || this.editor.editing.view.isComposing || event.key !== 'Escape') return;
			if (!this._view?.isOpen) return;
			event.preventDefault();
			evt.stop();
			this._closeAndFocusEditable();
		});
	}

	override afterInit(): void {
		if (readFloatingToolbarConfig(this.editor.config.get('floatingToolbar')) === false) return;
		this._mount();
		this.listenTo(this.editor, 'ready', () => this._mount());
	}

	override destroy(): void {
		globalThis.removeEventListener?.('resize', this._onViewportChanged);
		globalThis.removeEventListener?.('scroll', this._onViewportChanged, true);
		this._view?.destroy();
		this._view = null;
		this._container = null;
		this._mounted = false;
		super.destroy();
	}

	focus(): boolean {
		if (this.editor.isReadOnly || isModalDialogOpen(this._container)) {
			this._view?.close();
			return false;
		}
		this._dismissedSelectionSignature = null;
		if (!this._view?.isOpen) this._syncNow();
		if (!this._view?.isOpen) return false;
		this._view.focus();
		return true;
	}

	close(): void {
		this._view?.close();
	}

	get view(): FloatingToolbarView | null {
		return this._view;
	}

	private _mount(): void {
		if (this._mounted) return;
		const container = this._resolveContainer();
		if (!container) return;

		this._container = container;
		this._mounted = true;
		ensurePositionedContainer(container);

		const view = this._ensureView();
		if (!view.isRendered) view.render();

		this._scheduleSync();
		this.listenTo(this.editor.model.selection, 'change:range', () => this._scheduleSync());
		this.listenTo(this.editor.model, 'change:data', () => this._scheduleSync());
		this.listenTo(this.editor, 'change:isReadOnly', () => {
			if (this.editor.isReadOnly) this._view?.close();
			else this._scheduleSync();
		});
		this.listenTo(this.editor.editing.view, 'change:isComposing', (_info, isComposing) => {
			if (isComposing) this._view?.close();
			else this._scheduleSync();
		});
		globalThis.addEventListener?.('resize', this._onViewportChanged);
		globalThis.addEventListener?.('scroll', this._onViewportChanged, true);
	}

	private _ensureView(): FloatingToolbarView {
		if (this._view && !this._view.isDestroyed) return this._view;
		const view = new FloatingToolbarView(this.editor.locale);
		view.setItems(this._resolveToolbarItems());
		view.on('escape', () => this._closeAndFocusEditable());
		this._view = view;
		return view;
	}

	private _resolveToolbarItems(): ToolbarItem[] {
		const ui = getEditorUI(this.editor);
		const config = normalizedConfig(this.editor.config.get('floatingToolbar'));
		const itemNames = config.items ?? DEFAULT_FLOATING_TOOLBAR_ITEMS;
		if (!ui) return [];
		const items: ToolbarItem[] = [];
		for (const item of itemNames) {
			if (item === '|' || item === '-') {
				items.push(item);
				continue;
			}
			if (ui.componentFactory.has(item)) items.push(ui.componentFactory.create(item));
		}
		return items;
	}

	private _scheduleSync(): void {
		if (this._syncScheduled) return;
		this._syncScheduled = true;
		queueMicrotask(() => {
			this._syncScheduled = false;
			this._syncNow();
		});
	}

	private _syncNow(): void {
		const config = readFloatingToolbarConfig(this.editor.config.get('floatingToolbar'));
		if (config === false || config.enabled === false || this.editor.isReadOnly || this.editor.editing.view.isComposing) {
			this._view?.close();
			return;
		}
		const selection = this.editor.model.selection;
		if (selection.isCollapsed || !selectionTouchesText(selection)) {
			this._dismissedSelectionSignature = null;
			this._view?.close();
			return;
		}
		const selectionSignature = signatureForSelection(selection);
		if (this._dismissedSelectionSignature === selectionSignature) {
			this._view?.close();
			return;
		}
		this._dismissedSelectionSignature = null;
		if (!selectionHasEditableFocus(this.editor, this._view?.element ?? null)) {
			this._view?.close();
			return;
		}
		const container = this._container ?? this._resolveContainer();
		if (!container) return;
		this._container = container;
		ensurePositionedContainer(container);
		const anchorRect = readNativeSelectionRect() ?? readEditableFallbackRect(this.editor);
		if (!anchorRect) {
			this._view?.close();
			return;
		}
		const viewportWidth = globalThis.innerWidth || 1024;
		const viewportHeight = globalThis.innerHeight || 768;
		if (!rectIntersectsViewport(anchorRect, viewportWidth, viewportHeight)) {
			this._view?.close();
			return;
		}
		const view = this._ensureView();
		if (!view.isRendered) view.render();
		if (view.element && !view.element.parentNode) container.appendChild(view.element);
		view.open({
			rect: anchorRect,
			containerRect: container.getBoundingClientRect(),
			containerScrollLeft: container.scrollLeft,
			containerScrollTop: container.scrollTop,
			viewportWidth,
			viewportHeight,
			viewportScaleX: readEffectiveCssZoom(container),
			viewportScaleY: readEffectiveCssZoom(container),
			offset: normalizeOffset(config.offset),
			reservedTop: resolveEditableElement(this.editor)?.getBoundingClientRect().top,
		});
	}

	private _closeAndFocusEditable(): void {
		this._dismissedSelectionSignature = signatureForSelection(this.editor.model.selection);
		this._view?.close();
		if (!this.editor.editing.view.isComposing) resolveEditableElement(this.editor)?.focus();
	}

	private _resolveContainer(): HTMLElement | null {
		const config = readFloatingToolbarConfig(this.editor.config.get('floatingToolbar'));
		if (config !== false && config.container) return config.container;
		const editable = resolveEditableElement(this.editor);
		return editable?.parentElement ?? resolveEditorUIElement(this.editor) ?? null;
	}
}

export function readFloatingToolbarConfig(input: unknown): false | FloatingToolbarConfig {
	if (input === false) return false;
	return normalizedConfig(input);
}

export function selectionTouchesText(selection: model.Selection): boolean {
	if (selection.isCollapsed) return false;
	for (const range of selection.getRanges()) {
		try {
			for (const step of range.getWalker()) {
				if (step.type === 'text' && step.length > 0) return true;
			}
		} catch {
			if (range.start.textNode || range.end.textNode) return true;
		}
	}
	return false;
}

function normalizedConfig(input: unknown): FloatingToolbarConfig {
	const config = (input ?? {}) as FloatingToolbarConfigInput;
	if (config === false || !config) return {};
	return config;
}

function resolveEditableElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.editableView?.element ?? candidate.ui?.view?.editable?.element ?? null;
}

function resolveEditorUIElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.element ?? null;
}

function selectionHasEditableFocus(editor: Editor, floatingToolbarElement: HTMLElement | null): boolean {
	const editable = resolveEditableElement(editor);
	const active = editable?.ownerDocument?.activeElement;
	if (!editable || !active) return false;
	if (active === editable || editable.contains(active)) return true;
	if (floatingToolbarElement && (active === floatingToolbarElement || floatingToolbarElement.contains(active))) {
		return true;
	}
	return false;
}

function signatureForSelection(selection: model.Selection): string {
	return [...selection.getRanges()]
		.map(range => `${positionSignature(range.start)}..${positionSignature(range.end)}`)
		.join('|');
}

function positionSignature(position: model.Position): string {
	const root = position.root;
	const rootName = 'rootName' in root ? String(root.rootName) : 'fragment';
	return `${rootName}:${position.path.join('/')}`;
}

function ensurePositionedContainer(container: HTMLElement): void {
	if (container.style.position) return;
	const computed = globalThis.getComputedStyle?.(container).position;
	if (computed && computed !== 'static') return;
	container.style.position = 'relative';
}

function readNativeSelectionRect(): DOMRectReadOnly | null {
	const selection = globalThis.document?.getSelection?.();
	if (!selection || selection.rangeCount === 0) return null;
	try {
		const rect = selection.getRangeAt(0).getBoundingClientRect();
		if (rect.width > 0 || rect.height > 0) return rect;
	} catch {
		return null;
	}
	return null;
}

function readEditableFallbackRect(editor: Editor): DOMRectReadOnly | null {
	const editable = resolveEditableElement(editor);
	const rect = editable?.getBoundingClientRect();
	if (!rect) return null;
	const width = Math.max(1, rect.width || 1);
	return new DOMRect(rect.left + width / 2, rect.top, 1, 1);
}

function rectIntersectsViewport(rect: DOMRectReadOnly, viewportWidth: number, viewportHeight: number): boolean {
	return rect.right > 0 && rect.left < viewportWidth && rect.bottom > 0 && rect.top < viewportHeight;
}

function readEffectiveCssZoom(element: HTMLElement | null): number {
	let scale = 1;
	let current: HTMLElement | null = element;
	while (current) {
		const raw = globalThis.getComputedStyle?.(current).getPropertyValue('zoom') || current.style.zoom;
		const value = Number.parseFloat(raw);
		if (Number.isFinite(value) && value > 0) scale *= value;
		current = current.parentElement;
	}
	return scale;
}
