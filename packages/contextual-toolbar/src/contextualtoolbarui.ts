// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';
import { isModalDialogOpen, type ComponentFactory, type ToolbarItem, type View as UIView } from '@editor-clone/ui';
import {
	CONTEXTUAL_TOOLBAR_UI_PLUGIN,
	CONTEXTUAL_WIDGET_MODEL_NAMES,
	DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS,
	FOCUS_CONTEXTUAL_TOOLBAR_KEYSTROKE,
} from './constants.js';
import ContextualToolbarView from './contextualtoolbarview.js';
import type {
	ContextualToolbarConfig,
	ContextualToolbarConfigInput,
	ContextualToolbarTarget,
	ContextualToolbarWidgetName,
} from './types.js';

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

type RendererAccess = {
	_getDomRoot(): HTMLElement | null;
};

type ViewDocumentWithRenderer = view.ViewDocument & {
	_getRenderer?(): RendererAccess | null;
};

type ViewElementWithDom = view.ViewElement & {
	readonly _domElement?: HTMLElement | null;
};

/** Mounts and synchronizes the selected-widget contextual toolbar. */
export default class ContextualToolbarUI extends Plugin {
	static override readonly pluginName = CONTEXTUAL_TOOLBAR_UI_PLUGIN;

	private _view: ContextualToolbarView | null = null;
	private _container: HTMLElement | null = null;
	private _currentTarget: ContextualToolbarTarget | null = null;
	private _currentWidget: ContextualToolbarWidgetName | null = null;
	private _mounted = false;
	private _syncScheduled = false;
	private readonly _onViewportChanged = (): void => this._scheduleSync();

	override init(): void {
		this.editor.config.define({
			contextualToolbar: {
				enabled: true,
				container: null,
				offset: 8,
				items: DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS,
			} satisfies ContextualToolbarConfig,
		});

		const focusContextualToolbar = (_event: KeyboardEvent, cancel: () => void): boolean => {
			if (this.editor.editing.view.isComposing) return false;
			if (isModalDialogOpen(this._container)) return false;
			if (!this._view?.isOpen) this._syncNow();
			if (!this._view?.isOpen) return false;
			this._view.focus();
			cancel();
			return true;
		};

		this.editor.keystrokes.set(
			FOCUS_CONTEXTUAL_TOOLBAR_KEYSTROKE,
			focusContextualToolbar,
			{ priority: 'high' },
		);
		this.editor.keystrokes.set('Alt+F10', focusContextualToolbar, { priority: 'highest' });

		this.listenTo(this.editor.editing.view, 'keydown', (evt, ...args) => {
			const event = args[0] as KeyboardEvent;
			if (event.isComposing || this.editor.editing.view.isComposing || event.key !== 'Escape') return;
			if (!this._view?.isOpen) return;
			event.preventDefault();
			evt.stop();
			this._closeAndFocusTarget();
		});
	}

	override afterInit(): void {
		if (readContextualToolbarConfig(this.editor.config.get('contextualToolbar')) === false) return;
		this._mount();
		this.listenTo(this.editor, 'ready', () => this._mount());
	}

	override destroy(): void {
		globalThis.removeEventListener?.('resize', this._onViewportChanged);
		globalThis.removeEventListener?.('scroll', this._onViewportChanged, true);
		this._view?.destroy();
		this._view = null;
		this._container = null;
		this._currentTarget = null;
		this._currentWidget = null;
		this._mounted = false;
		super.destroy();
	}

	focus(): boolean {
		if (!this._view?.isOpen) this._syncNow();
		if (!this._view?.isOpen) return false;
		this._view.focus();
		return true;
	}

	close(): void {
		this._view?.close();
		this._currentTarget = null;
	}

	get view(): ContextualToolbarView | null {
		return this._view;
	}

	get currentTarget(): ContextualToolbarTarget | null {
		return this._currentTarget;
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

		this.listenTo(this.editor.model.selection, 'change:range', () => this._scheduleSync());
		this.listenTo(this.editor.model, 'change:data', () => this._scheduleSync());
		this.listenTo(this.editor.editing.view, 'change:isComposing', (_info, isComposing) => {
			if (isComposing) this.close();
			else this._scheduleSync();
		});
		this.listenTo(this.editor.editing.view, 'dragstart', () => this.close());
		this.listenTo(this.editor.editing.view, 'dragend', () => this._scheduleSync());
		this.listenTo(this.editor.editing.view, 'drop', () => this._scheduleSync());
		globalThis.addEventListener?.('resize', this._onViewportChanged);
		globalThis.addEventListener?.('scroll', this._onViewportChanged, true);
		this._scheduleSync();
	}

	private _ensureView(): ContextualToolbarView {
		if (this._view && !this._view.isDestroyed) return this._view;
		const view = new ContextualToolbarView(this.editor.locale);
		view.on('escape', () => this._closeAndFocusTarget());
		this._view = view;
		return view;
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
		const config = readContextualToolbarConfig(this.editor.config.get('contextualToolbar'));
		if (config === false || config.enabled === false || this.editor.editing.view.isComposing) {
			this.close();
			return;
		}
		const target = findContextualToolbarTarget(this.editor);
		if (!target) {
			this.close();
			return;
		}
		if (!isRectVisibleInViewport(target.rect, globalThis.innerWidth || 1024, globalThis.innerHeight || 768)) {
			this.close();
			return;
		}
		this._openTarget(target, config);
	}

	private _openTarget(target: ContextualToolbarTarget, config: ContextualToolbarConfig): void {
		const container = this._container ?? this._resolveContainer();
		if (!container) return;
		this._container = container;
		ensurePositionedContainer(container);
		this._currentTarget = target;

		const view = this._ensureView();
		if (this._currentWidget !== target.widget) {
			this._currentWidget = target.widget;
			view.setItems(this._resolveToolbarItems(target.widget, config));
		}
		if (!view.isRendered) view.render();
		if (view.element && !view.element.parentNode) container.appendChild(view.element);
		view.open({
			rect: target.rect,
			containerRect: nonZeroRect(container.getBoundingClientRect(), 0, 0, 1024, 768),
			viewportWidth: globalThis.innerWidth || 1024,
			viewportHeight: globalThis.innerHeight || 768,
			viewportScaleX: readEffectiveCssZoom(container),
			viewportScaleY: readEffectiveCssZoom(container),
			offset: normalizeOffset(config.offset),
			widget: target.widget,
		});
	}

	private _resolveToolbarItems(widget: ContextualToolbarWidgetName, config: ContextualToolbarConfig): ToolbarItem[] {
		const ui = getEditorUI(this.editor);
		const configured = config.items?.[widget];
		const itemNames = configured ?? DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS[widget];
		if (!ui) return [];
		const items: ToolbarItem[] = [];
		for (const item of itemNames) {
			if (item === '|' || item === '-') {
				items.push(item);
				continue;
			}
			if (!ui.componentFactory.has(item)) continue;
			const view = ui.componentFactory.create(item);
			this._wireFocusReturn(view);
			items.push(view);
		}
		return items;
	}

	private _wireFocusReturn(item: UIView): void {
		item.on('execute', () => {
			queueMicrotask(() => this._focusCurrentTargetOrEditable());
		});
	}

	private _closeAndFocusTarget(): void {
		this.close();
		this._focusCurrentTargetOrEditable();
	}

	private _focusCurrentTargetOrEditable(): void {
		if (this.editor.editing.view.isComposing) return;
		const target = this._currentTarget;
		const dom = target ? this._domElementForModelElement(target.element) : null;
		if (dom) {
			focusElement(dom);
			return;
		}
		resolveEditableElement(this.editor)?.focus();
	}

	private _domElementForModelElement(element: model.Element): HTMLElement | null {
		const renderer = (this.editor.editing.view as ViewDocumentWithRenderer)._getRenderer?.() ?? null;
		const domRoot = renderer?._getDomRoot() ?? null;
		const viewElement = this.editor.editing.mapper.toViewElement(element);
		const domElement = viewElement ? ((viewElement as ViewElementWithDom)._domElement ?? null) : null;
		if (!domElement) return null;
		if (domRoot && !domRoot.contains(domElement)) return null;
		return domElement;
	}

	private _resolveContainer(): HTMLElement | null {
		const config = readContextualToolbarConfig(this.editor.config.get('contextualToolbar'));
		if (config !== false && config.container) return config.container;
		const editable = resolveEditableElement(this.editor);
		return editable?.parentElement ?? resolveEditorUIElement(this.editor) ?? null;
	}
}

export function readContextualToolbarConfig(input: unknown): false | ContextualToolbarConfig {
	if (input === false) return false;
	const config = (input ?? {}) as ContextualToolbarConfigInput;
	if (config === false || !config) return {};
	return config;
}

export function normalizeOffset(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 8;
}

export function findContextualToolbarTarget(editor: Editor): ContextualToolbarTarget | null {
	const selection = editor.model.selection;
	const selected = selection.getSelectedElement();
	const fromSelected = selected instanceof model.Element ? normalizeCandidate(editor, selected) : null;
	if (fromSelected) return targetFromElement(editor, fromSelected);

	const selectedRoot = selectedRootWidget(editor);
	if (selectedRoot) return targetFromElement(editor, selectedRoot);

	const position = selection.getFirstPosition();
	if (!position) return null;

	let positionParent: model.Element | model.DocumentFragment;
	try {
		positionParent = position.parent;
	} catch {
		// Stale selection during a paste rewrite — see Selection.getSelectedElement.
		return null;
	}
	const ancestor = closestContextualAncestor(editor, positionParent);
	if (ancestor) return targetFromElement(editor, ancestor);
	return null;
}

function targetFromElement(editor: Editor, element: model.Element): ContextualToolbarTarget | null {
	const widget = widgetNameForModel(element.name);
	if (!widget) return null;
	return { widget, element, rect: rectForElement(editor, element) };
}

function selectedRootWidget(editor: Editor): model.Element | null {
	const selection = editor.model.selection;
	for (const range of selection.getRanges()) {
		if (range.start.parent !== range.end.parent || !(range.start.parent instanceof model.RootElement)) continue;
		if (range.end.offset - range.start.offset !== 1) continue;
		const child = range.start.parent.getChildAtOffset(range.start.offset);
		if (child instanceof model.Element) {
			const normalized = normalizeCandidate(editor, child);
			if (normalized) return normalized;
		}
	}
	return null;
}

function closestContextualAncestor(
	editor: Editor,
	start: model.Element | model.DocumentFragment,
): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = start;
	while (current) {
		if (current instanceof model.Element) {
			const normalized = normalizeCandidate(editor, current);
			if (normalized) return normalized;
		}
		current = current.parent ?? null;
	}
	return null;
}

function normalizeCandidate(editor: Editor, element: model.Element): model.Element | null {
	const widget = widgetNameForModel(element.name);
	if (!widget) return null;
	if (widget === 'image' && element.name === 'imageCaption') {
		return element.parent instanceof model.Element && widgetNameForModel(element.parent.name) === 'image'
			? element.parent
			: null;
	}
	if (widget === 'details' && element.name !== 'details') {
		let current: model.NodeParent | null = element.parent ?? null;
		while (current) {
			if (current instanceof model.Element && current.name === 'details') return current;
			current = current.parent ?? null;
		}
		return null;
	}
	if (
		widget === 'table' ||
		widget === 'image' ||
		widget === 'mediaEmbed' ||
		widget === 'math' ||
		widget === 'details'
	) {
		return editor.model.schema.isRegistered(element.name) ? element : null;
	}
	return null;
}

export function widgetNameForModel(modelName: string): ContextualToolbarWidgetName | null {
	for (const [widget, names] of Object.entries(CONTEXTUAL_WIDGET_MODEL_NAMES) as [
		ContextualToolbarWidgetName,
		readonly string[],
	][]) {
		if (names.includes(modelName)) return widget;
	}
	return null;
}

function rectForElement(editor: Editor, element: model.Element): DOMRectReadOnly {
	const dom = domElementForModelElement(editor, element);
	const rect = dom?.getBoundingClientRect();
	if (rect && !isZeroLayoutRect(rect)) return rect;
	const editable = resolveEditableElement(editor);
	return nonZeroRect(editable?.getBoundingClientRect(), 24, 24, 720, 120);
}

function domElementForModelElement(editor: Editor, element: model.Element): HTMLElement | null {
	const viewElement = editor.editing.mapper.toViewElement(element);
	const domElement = viewElement ? ((viewElement as ViewElementWithDom)._domElement ?? null) : null;
	return domElement instanceof HTMLElement ? domElement : null;
}

function resolveEditableElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.editableView?.element ?? candidate.ui?.view?.editable?.element ?? null;
}

function resolveEditorUIElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.element ?? null;
}

function ensurePositionedContainer(container: HTMLElement): void {
	if (container.style.position) return;
	const computed = globalThis.getComputedStyle?.(container).position;
	if (computed && computed !== 'static') return;
	container.style.position = 'relative';
}

function nonZeroRect(
	rect: DOMRectReadOnly | undefined | null,
	left: number,
	top: number,
	width: number,
	height: number,
): DOMRectReadOnly {
	return rect && !isZeroLayoutRect(rect) ? rect : new DOMRect(left, top, width, height);
}

function isZeroLayoutRect(rect: DOMRectReadOnly): boolean {
	return (
		rect.left === 0 &&
		rect.top === 0 &&
		rect.right === 0 &&
		rect.bottom === 0 &&
		rect.width === 0 &&
		rect.height === 0
	);
}

function isRectVisibleInViewport(rect: DOMRectReadOnly, viewportWidth: number, viewportHeight: number): boolean {
	if (isZeroLayoutRect(rect)) return true;
	return rect.right > 0 && rect.bottom > 0 && rect.left < viewportWidth && rect.top < viewportHeight;
}

function focusElement(element: HTMLElement): void {
	const previousTabIndex = element.getAttribute('tabindex');
	if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1');
	element.focus({ preventScroll: true });
	if (previousTabIndex === null) element.removeAttribute('tabindex');
	else element.setAttribute('tabindex', previousTabIndex);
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
