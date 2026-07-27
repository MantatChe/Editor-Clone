// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import type { PluginConstructor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { EditorCloneError } from '@editor-clone/utils';
import { applyContentLanguageAttributes, withDefaultUiLanguageConfig } from '@editor-clone/ui';
import type { EditorThemeConfig } from '@editor-clone/ui';
import ClassicEditorUI, {
	type ClassicEditorAutoResizeConfig,
	type ClassicEditorContextMenuConfig,
	type ClassicEditorElementPathConfig,
	type ClassicEditorInlineConfig,
	type ClassicEditorResizeConfig,
	type ClassicEditorUIConfig,
} from './classiceditorui.js';
import { DEFAULT_TOOLBAR_ITEMS } from './defaulttoolbar.js';

export interface ClassicEditorConfig extends EditorCreateConfig {
	readonly toolbar?: ClassicEditorToolbarConfig;
	readonly theme?: EditorThemeConfig;
	readonly title?: string;
	readonly resize?: ClassicEditorResizeConfig;
	readonly autoResize?: ClassicEditorAutoResizeConfig;
	readonly elementPath?: ClassicEditorElementPathConfig;
	readonly contextMenu?: ClassicEditorContextMenuConfig;
	/** Displays an accessible application menu bar. */
	readonly menuBar?: boolean;
	/** Enables page-style, in-flow editing chrome without default stylesheet requests. */
	readonly inline?: ClassicEditorInlineConfig;
	/** Browser-native spelling, correction, capitalization, and completion services. */
	readonly nativeTextServices?: ClassicEditorNativeTextServicesConfig;
	/** Enables the browser's native spellchecker on the editable. */
	readonly spellcheck?: boolean;
	/** Migration alias for TinyMCE's native-spellchecker option. */
	readonly browser_spellcheck?: boolean;
	/** Migration alias for integrations using TinyMCE's lower-case option. */
	readonly contextmenu?: ClassicEditorContextMenuConfig;
	/** Migration alias that hides an unavailable Style/Formats context action. */
	readonly style_formats_autohide?: boolean;
	/** TinyMCE-compatible named style definitions consumed by the Style plugin. */
	readonly style_formats?: readonly unknown[];
	/** Migration alias for integrations using the public TinyMCE option. */
	readonly autoresize_bottom_margin?: number;
}

export interface ClassicEditorNativeTextServicesConfig {
	readonly spellcheck?: boolean;
	readonly autocorrect?: boolean;
	readonly autocapitalize?: 'off' | 'none' | 'sentences' | 'words' | 'characters';
	readonly autocomplete?: boolean;
}

export interface ClassicEditorToolbarContext {
	readonly editor: ClassicEditor;
	readonly sourceElement: HTMLElement | null;
}

export type ClassicEditorToolbarConfig =
	| ClassicEditorUIConfig['toolbar']
	| ((context: ClassicEditorToolbarContext) => ClassicEditorUIConfig['toolbar']);

export interface ClassicEditorFocusOptions {
	readonly rootName?: string;
	readonly offset?: number;
	readonly path?: readonly number[];
	readonly preventScroll?: boolean;
}

export type ClassicEditorCreateSource = HTMLElement | Element | string | ClassicEditorConfig | null;

/**
 * Tracks DOM elements that already have a ClassicEditor mounted.
 * Prevents accidental double-initialization on the same element.
 */
const _mountedElements = new WeakSet<HTMLElement>();
const _mountedEditorsBySourceId = new Map<string, ClassicEditor>();

type DomClipboardHandler = (event: Event) => void;
type DomDragHandler = (event: Event) => void;

/**
 * Classic (toolbar + boxed editable) editor implementation.
 */
export default class ClassicEditor extends Editor {
	static readonly instancesBySourceId: ReadonlyMap<string, ClassicEditor> = _mountedEditorsBySourceId;

	readonly ui: ClassicEditorUI;

	private _domConverter: view.DomConverter | null = null;
	private _renderer: view.Renderer | null = null;
	private readonly _observers: view.Observer[] = [];
	private _editableElement: HTMLElement | null = null;
	private _clipboardHandlers: DomClipboardHandler[] = [];
	private _dragHandlers: DomDragHandler[] = [];
	private _sourceElement: HTMLElement | null = null;
	private _sourceElementOriginalDisplay: string | null = null;
	private _sourceForm: HTMLFormElement | null = null;
	private _sourceFormSubmitHandler: ((event: Event) => void) | null = null;
	private _outsidePointerHandler: ((event: Event) => void) | null = null;
	private _readOnlySpaceGuardHandler: ((event: KeyboardEvent) => void) | null = null;
	private _readOnlySpaceGuardActive = false;

	constructor(config: ClassicEditorConfig = {}) {
		super(withDefaultUiLanguageConfig(config));
		this.ui = new ClassicEditorUI(this);
	}

	static getInstanceById(id: string): ClassicEditor | null {
		const key = normalizeSourceElementId(id);
		return key ? (_mountedEditorsBySourceId.get(key) ?? null) : null;
	}

	static async destroyById(id: string): Promise<boolean> {
		const editor = this.getInstanceById(id);
		if (!editor) return false;
		await editor.destroy();
		return true;
	}

	static async create(
		sourceElementOrData: ClassicEditorCreateSource = {},
		config: ClassicEditorConfig = {},
	): Promise<ClassicEditor> {
		const sourceElement = normalizeSourceElement(sourceElementOrData);

		// Guard against re-entrance: throw if create() is called twice on the same element.
		if (sourceElement) {
			if (_mountedElements.has(sourceElement)) {
				throw new EditorCloneError('core:editor-already-initialized', {
					element: sourceElement,
				});
			}
		}

		let mergedConfig: ClassicEditorConfig = { ...config };
		let initialData = config.initialData ?? '';
		let hasExplicitInitialData = Object.hasOwn(config, 'initialData');

		if (typeof sourceElementOrData === 'string') {
			initialData = sourceElementOrData;
			hasExplicitInitialData = true;
		} else if (sourceElement) {
			if (!hasExplicitInitialData) initialData = readSourceElementData(sourceElement);
		} else {
			mergedConfig = { ...sourceElementOrData, ...config };
			initialData = mergedConfig.initialData ?? initialData;
			hasExplicitInitialData = Object.hasOwn(mergedConfig, 'initialData');
		}

		if (!mergedConfig.plugins) {
			mergedConfig = { ...mergedConfig, plugins: await loadDefaultPlugins() };
		}
		if (!mergedConfig.toolbar) {
			mergedConfig = {
				...mergedConfig,
				toolbar: { items: [...DEFAULT_TOOLBAR_ITEMS] },
			};
		}

		const editor = new this({ ...mergedConfig, initialData });
		await editor._bootstrap(mergedConfig.plugins);
		const toolbar = resolveClassicToolbarConfig(mergedConfig.toolbar, editor, sourceElement);

		editor.ui.init({
			theme: mergedConfig.theme,
			toolbar: toolbar ?? { items: [...DEFAULT_TOOLBAR_ITEMS] },
			resize: mergedConfig.resize,
			autoResize:
				mergedConfig.autoResize ??
				(mergedConfig.autoresize_bottom_margin !== undefined
					? { enabled: true, bottomMargin: mergedConfig.autoresize_bottom_margin }
					: undefined),
			elementPath: mergedConfig.elementPath,
			contextMenu: mergedConfig.contextMenu ?? mergedConfig.contextmenu,
			menuBar: mergedConfig.menuBar,
			inline: mergedConfig.inline,
		});

		if (sourceElement && editor.ui.view.element) {
			const sourceForm = sourceElement instanceof HTMLTextAreaElement ? sourceElement.form : null;
			copyExplicitSourceElementSizing(sourceElement, editor.ui.view.element);
			if (sourceElement instanceof HTMLTextAreaElement) {
				editor._sourceElementOriginalDisplay = sourceElement.style.display;
				sourceElement.style.display = 'none';
				sourceElement.after(editor.ui.view.element);
			} else {
				sourceElement.replaceWith(editor.ui.view.element);
			}
			editor._sourceElement = sourceElement;
			editor._sourceForm = sourceForm;
			editor._wireSourceElementSync();
			_mountedElements.add(sourceElement);
			const sourceId = normalizeSourceElementId(sourceElement.id);
			if (sourceId) _mountedEditorsBySourceId.set(sourceId, editor);
		}

		editor._mountEditingDom();
		editor.fire('ready');
		return editor;
	}

	private _mountEditingDom(): void {
		const viewDoc = this.editing.view;
		const editable = this.ui.view.editableView.element;
		if (!editable) return;

		this._editableElement = editable;

		applyContentLanguageAttributes(editable, this.locale);
		this._copySafeSourceElementAttributes(editable);
		this._applyNativeTextServices(editable);

		const ariaLabel = this.config.get('ariaLabel') as string | undefined;
		const title = this.config.get('title') as string | undefined;
		if (ariaLabel) {
			editable.setAttribute('aria-label', ariaLabel);
		} else if (typeof title === 'string' && title.trim()) {
			editable.setAttribute('aria-label', title.trim());
		} else if (!editable.hasAttribute('aria-label') && !editable.hasAttribute('aria-labelledby')) {
			editable.setAttribute('aria-label', this.t('Rich Text Editor'));
		}
		this._syncReadOnlyEditable();
		this.on('change:isReadOnly', () => this._syncReadOnlyEditable());
		this._readOnlySpaceGuardHandler = event => {
			if (!this.isReadOnly || !this._readOnlySpaceGuardActive || !isSpaceKey(event)) return;

			const target = event.target;
			if (target instanceof Node && this.ui.view.toolbar?.element?.contains(target)) return;
			event.preventDefault();
		};
		editable.ownerDocument.addEventListener('keydown', this._readOnlySpaceGuardHandler, true);

		const domConverter = new view.DomConverter(viewDoc);
		const renderer = new view.Renderer(domConverter, viewDoc);
		this._domConverter = domConverter;
		this._renderer = renderer;

		viewDoc.attachRenderer(renderer);
		renderer.attachTo(editable);

		const observers = [
			new view.KeyObserver(viewDoc),
			new view.InputObserver(viewDoc, domConverter),
			new view.CompositionObserver(viewDoc, renderer),
			new view.FocusObserver(viewDoc),
			new view.SelectionObserver(viewDoc, domConverter),
			new view.MobileSelectionObserver(viewDoc),
			new view.TouchObserver(viewDoc),
			new view.MouseObserver(viewDoc),
			new view.MutationObserver(viewDoc),
		];

		for (const observer of observers) {
			viewDoc.addObserver(observer);
			observer.observe(editable);
			this._observers.push(observer);
		}

		this.listenTo(viewDoc, 'keydown', (_evt, ...args) => {
			this.keystrokes.press(args[0] as KeyboardEvent);
		});

		this.listenTo(viewDoc, 'mutation', () => {
			if (viewDoc.isComposing) return;
			viewDoc.forceRender();
		});

		this._wireClipboardDomEvents(editable, viewDoc);
		this._wireDragDropDomEvents(editable, viewDoc);
		this._wireExternalSelectionClear(editable);
		this.editing.forceRender();
		this._autoUpdateSourceElement();
	}

	/**
	 * Synchronizes the replaced source element with the current editor data.
	 *
	 * Classic integrations often read the original textarea from AJAX submit
	 * handlers before the browser performs a native form submission. Keeping the
	 * source element current on each data change and again during submit capture
	 * ensures those handlers observe fresh data without requiring a timeout.
	 */
	updateSourceElement(): void {
		const source = this._sourceElement;
		if (!source) return;
		writeSourceElementData(source, this.getData());
	}

	private _wireSourceElementSync(): void {
		this.listenTo(this.model, 'change:data', () => this._autoUpdateSourceElement());
		const form = this._sourceForm;
		if (!form) return;
		const handler = (): void => this._autoUpdateSourceElement();
		form.addEventListener('submit', handler, true);
		this._sourceFormSubmitHandler = handler;
	}

	private _autoUpdateSourceElement(): void {
		const source = this._sourceElement;
		if (!source || !shouldAutoSyncSourceElement(source)) return;
		this.updateSourceElement();
	}

	private _syncReadOnlyEditable(): void {
		const editable = this.ui.view.editableView.element;
		if (!editable) return;
		const isReadOnly = this.isReadOnly;
		if (isReadOnly) {
			const activeElement = editable.ownerDocument.activeElement;
			this._readOnlySpaceGuardActive = activeElement === editable || editable.contains(activeElement);
		} else {
			this._readOnlySpaceGuardActive = false;
		}
		editable.setAttribute('contenteditable', isReadOnly ? 'false' : 'true');
		editable.setAttribute('aria-readonly', String(isReadOnly));
		editable.classList.toggle('ck-read-only', isReadOnly);
	}

	private _copySafeSourceElementAttributes(editable: HTMLElement): void {
		const source = this._sourceElement;
		if (!source) return;

		for (const name of [
			'dir',
			'lang',
			'title',
			'tabindex',
			'aria-label',
			'aria-labelledby',
			'aria-describedby',
		] as const) {
			const value = source.getAttribute(name);
			if (value !== null) editable.setAttribute(name, value);
		}

		if (!editable.hasAttribute('aria-label') && !editable.hasAttribute('aria-labelledby')) {
			const labelIds = findAssociatedSourceLabelIds(source);
			if (labelIds.length > 0) editable.setAttribute('aria-labelledby', labelIds.join(' '));
		}
	}

	/**
	 * Updates browser-native text services without recreating the editor.
	 *
	 * Disabled services remain explicit attributes so browser defaults cannot
	 * silently vary between embedded editor hosts.
	 */
	setNativeTextServices(options: ClassicEditorNativeTextServicesConfig): void {
		const editable = this.ui.view.editableView.element;
		if (!editable) return;
		applyNativeTextServiceAttributes(editable, normalizeNativeTextServices(options));
	}

	private _applyNativeTextServices(editable: HTMLElement): void {
		const configured = this.config.get('nativeTextServices') as ClassicEditorNativeTextServicesConfig | undefined;
		const directSpellcheck = this.config.get('spellcheck');
		const migrationSpellcheck = this.config.get('browser_spellcheck');
		const sourceSpellcheck = readBooleanAttribute(this._sourceElement, 'spellcheck');
		applyNativeTextServiceAttributes(
			editable,
			normalizeNativeTextServices({
				...configured,
				spellcheck:
					configured?.spellcheck ??
					(typeof directSpellcheck === 'boolean' ? directSpellcheck : undefined) ??
					(typeof migrationSpellcheck === 'boolean' ? migrationSpellcheck : undefined) ??
					sourceSpellcheck,
			}),
		);
	}

	focus(positionOrOptions?: number | model.Position | ClassicEditorFocusOptions): void {
		this._setFocusSelection(positionOrOptions);
		const focusOptions =
			typeof positionOrOptions === 'object' && !(positionOrOptions instanceof model.Position)
				? { preventScroll: positionOrOptions.preventScroll ?? true }
				: { preventScroll: true };
		this.ui.view.editableView.element?.focus(focusOptions);
	}

	private _setFocusSelection(
		positionOrOptions: number | model.Position | ClassicEditorFocusOptions | undefined,
	): void {
		if (positionOrOptions === undefined) return;

		const position = this._resolveFocusPosition(positionOrOptions);
		if (!position) return;

		this.model.change(writer => {
			writer.setSelection(position);
		});
	}

	private _resolveFocusPosition(
		positionOrOptions: number | model.Position | ClassicEditorFocusOptions,
	): model.Position | null {
		if (positionOrOptions instanceof model.Position) return positionOrOptions;

		const rootName = typeof positionOrOptions === 'object' ? (positionOrOptions.rootName ?? 'main') : 'main';
		const root = this.model.getRoot(rootName);
		if (!root) return null;

		if (typeof positionOrOptions === 'object' && positionOrOptions.path) {
			return new model.Position(root, positionOrOptions.path);
		}

		const offset = typeof positionOrOptions === 'number' ? positionOrOptions : positionOrOptions.offset;
		if (typeof offset !== 'number' || !Number.isFinite(offset)) {
			return model.Position.fromParentAndOffset(root, root.maxOffset);
		}
		return positionFromTextOffset(root, offset);
	}

	private _wireExternalSelectionClear(editable: HTMLElement): void {
		const doc = editable.ownerDocument;
		const handler = (event: Event): void => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (this.ui.view.element?.contains(target)) return;
			if (editable.contains(target)) return;
			if (target instanceof Element && target.closest('.ck')) return;
			this._collapseSelectionAfterExternalPointer();
		};
		doc.addEventListener('mousedown', handler, true);
		doc.addEventListener('pointerdown', handler, true);
		this._outsidePointerHandler = handler;
	}

	private _collapseSelectionAfterExternalPointer(): void {
		const caret = this.model.selection.getLastPosition();
		if (!caret) return;
		this.model.change(writer => {
			writer.setSelection(caret);
			for (const [key] of [...this.model.selection.getAttributes()]) {
				writer.removeSelectionAttribute(key);
			}
		});
	}

	private _wireClipboardDomEvents(editable: HTMLElement, viewDoc: view.ViewDocument): void {
		const fire = (name: string) => {
			const handler: DomClipboardHandler = event => {
				viewDoc.fire(name, event);
			};
			editable.addEventListener(name, handler);
			this._clipboardHandlers.push(handler);
		};
		fire('paste');
		fire('copy');
		fire('cut');
	}

	private _wireDragDropDomEvents(editable: HTMLElement, viewDoc: view.ViewDocument): void {
		const fire = (name: string) => {
			const handler: DomDragHandler = event => {
				viewDoc.fire(name, event);
			};
			editable.addEventListener(name, handler);
			this._dragHandlers.push(handler);
		};
		fire('dragstart');
		fire('dragover');
		fire('dragleave');
		fire('drop');
		fire('dragend');
	}

	override async destroy(): Promise<void> {
		if (this._editableElement) {
			for (const handler of this._dragHandlers) {
				this._editableElement.removeEventListener('dragstart', handler);
				this._editableElement.removeEventListener('dragover', handler);
				this._editableElement.removeEventListener('dragleave', handler);
				this._editableElement.removeEventListener('drop', handler);
				this._editableElement.removeEventListener('dragend', handler);
			}
			for (const handler of this._clipboardHandlers) {
				this._editableElement.removeEventListener('paste', handler);
				this._editableElement.removeEventListener('copy', handler);
				this._editableElement.removeEventListener('cut', handler);
			}
			if (this._outsidePointerHandler) {
				this._editableElement.ownerDocument.removeEventListener('mousedown', this._outsidePointerHandler, true);
				this._editableElement.ownerDocument.removeEventListener(
					'pointerdown',
					this._outsidePointerHandler,
					true,
				);
			}
			if (this._readOnlySpaceGuardHandler) {
				this._editableElement.ownerDocument.removeEventListener(
					'keydown',
					this._readOnlySpaceGuardHandler,
					true,
				);
			}
		}
		this._outsidePointerHandler = null;
		this._readOnlySpaceGuardHandler = null;
		this._readOnlySpaceGuardActive = false;
		this._dragHandlers.length = 0;
		this._clipboardHandlers.length = 0;

		for (const observer of this._observers) {
			observer.destroy();
		}
		this._observers.length = 0;

		this.ui.destroy();
		this._renderer?.destroy();
		this._renderer = null;
		this._domConverter = null;
		this._editableElement = null;

		// Allow the source element to be reused for a new editor instance.
		if (this._sourceElement) {
			if (this._sourceForm && this._sourceFormSubmitHandler) {
				this._sourceForm.removeEventListener('submit', this._sourceFormSubmitHandler, true);
			}
			if (this._sourceElementOriginalDisplay !== null) {
				this._sourceElement.style.display = this._sourceElementOriginalDisplay;
			}
			_mountedElements.delete(this._sourceElement);
			const sourceId = normalizeSourceElementId(this._sourceElement.id);
			if (sourceId && _mountedEditorsBySourceId.get(sourceId) === this) {
				_mountedEditorsBySourceId.delete(sourceId);
			}
			this._sourceElement = null;
		}
		this._sourceElementOriginalDisplay = null;
		this._sourceForm = null;
		this._sourceFormSubmitHandler = null;

		await super.destroy();
	}
}

function normalizeSourceElementId(id: string): string | null {
	const trimmed = id.trim();
	return trimmed || null;
}

function resolveClassicToolbarConfig(
	config: ClassicEditorToolbarConfig | undefined,
	editor: ClassicEditor,
	sourceElement: HTMLElement | null,
): ClassicEditorUIConfig['toolbar'] {
	if (typeof config !== 'function') return config;
	const resolved = config({ editor, sourceElement });
	if (resolved === undefined || (typeof resolved === 'object' && resolved !== null)) return resolved;
	throw new TypeError('ClassicEditor toolbar callback must return a toolbar configuration object.');
}

interface NormalizedNativeTextServices {
	readonly spellcheck: boolean;
	readonly autocorrect: boolean;
	readonly autocapitalize: 'off' | 'none' | 'sentences' | 'words' | 'characters';
	readonly autocomplete: boolean;
}

function normalizeNativeTextServices(
	options: ClassicEditorNativeTextServicesConfig = {},
): NormalizedNativeTextServices {
	const autocapitalize = ['off', 'none', 'sentences', 'words', 'characters'].includes(options.autocapitalize ?? '')
		? options.autocapitalize!
		: 'off';
	return {
		spellcheck: options.spellcheck === true,
		autocorrect: options.autocorrect === true,
		autocapitalize,
		autocomplete: options.autocomplete === true,
	};
}

function applyNativeTextServiceAttributes(editable: HTMLElement, options: NormalizedNativeTextServices): void {
	editable.setAttribute('spellcheck', String(options.spellcheck));
	editable.setAttribute('autocorrect', options.autocorrect ? 'on' : 'off');
	editable.setAttribute('autocapitalize', options.autocapitalize);
	editable.setAttribute('autocomplete', options.autocomplete ? 'on' : 'off');
}

function readBooleanAttribute(element: HTMLElement | null, name: string): boolean | undefined {
	if (!element?.hasAttribute(name)) return undefined;
	const value = element.getAttribute(name)?.trim().toLowerCase();
	return value !== 'false' && value !== 'off' && value !== '0';
}

function isSpaceKey(event: KeyboardEvent): boolean {
	return event.key === ' ' || event.key === 'Spacebar' || event.code === 'Space';
}

function findAssociatedSourceLabelIds(source: HTMLElement): string[] {
	const sourceId = normalizeSourceElementId(source.id);
	if (!sourceId) return [];
	const labels = [...source.ownerDocument.querySelectorAll('label')].filter(label => label.htmlFor === sourceId);
	return labels.map((label, index) => ensureElementId(label, `editor-clone-label-${sourceId}-${index + 1}`));
}

function ensureElementId(element: HTMLElement, preferredId: string): string {
	if (element.id.trim()) return element.id;
	let id = sanitizeGeneratedId(preferredId);
	let counter = 2;
	while (element.ownerDocument.getElementById(id)) {
		id = `${sanitizeGeneratedId(preferredId)}-${counter++}`;
	}
	element.id = id;
	return id;
}

function sanitizeGeneratedId(value: string): string {
	const normalized = value
		.trim()
		.replace(/[^A-Za-z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return normalized || 'editor-clone-label';
}

function normalizeSourceElement(source: ClassicEditorCreateSource): HTMLElement | null {
	if (source === null) {
		throw new EditorCloneError('core:editor-source-element-missing', {
			message: 'ClassicEditor.create() requires a source HTMLElement when a query selector returns null.',
		});
	}
	if (typeof Element !== 'undefined' && source instanceof Element) {
		if (source instanceof HTMLElement) return source;
		throw new EditorCloneError('core:editor-source-element-invalid', {
			message: 'ClassicEditor.create() source element must be an HTMLElement.',
			element: source,
		});
	}
	return null;
}

function readSourceElementData(source: HTMLElement): string {
	if (source instanceof HTMLTextAreaElement) return source.value;
	return source.innerHTML.trim();
}

function writeSourceElementData(source: HTMLElement, data: string): void {
	if (source instanceof HTMLTextAreaElement) {
		source.value = data;
		return;
	}
	source.innerHTML = data;
}

function shouldAutoSyncSourceElement(source: HTMLElement): boolean {
	return source instanceof HTMLTextAreaElement;
}

function copyExplicitSourceElementSizing(source: HTMLElement, target: HTMLElement): void {
	const { width, minWidth, maxWidth } = source.style;
	if (width) target.style.width = width;
	if (minWidth) target.style.minWidth = minWidth;
	if (maxWidth) target.style.maxWidth = maxWidth;
}

function positionFromTextOffset(root: model.Element, offset: number): model.Position {
	const state = { remaining: Math.max(0, Math.floor(offset)) };
	const found = findPositionByTextOffset(root, state);
	return found ?? model.Position.fromParentAndOffset(root, root.maxOffset);
}

function findPositionByTextOffset(parent: model.Element, state: { remaining: number }): model.Position | null {
	for (const child of parent.getChildren()) {
		if (child instanceof model.Text) {
			const start = child.startOffset ?? 0;
			if (state.remaining <= child.data.length) {
				return model.Position.fromParentAndOffset(parent, start + state.remaining);
			}
			state.remaining -= child.data.length;
			continue;
		}

		if (child instanceof model.Element) {
			const found = findPositionByTextOffset(child, state);
			if (found) return found;
		}
	}

	return null;
}

async function loadDefaultPlugins(): Promise<ReadonlyArray<PluginConstructor>> {
	const { CLASSIC_EDITOR_PLUGINS } = await import('./plugins.js');
	return CLASSIC_EDITOR_PLUGINS;
}
