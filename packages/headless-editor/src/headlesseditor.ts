// SPDX-License-Identifier: MIT

import { Editor, type Command, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import {
	BoldEditing,
	CodeEditing,
	ItalicEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	UnderlineEditing,
} from '@editor-clone/basic-styles';
import { Enter } from '@editor-clone/enter';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { UndoEditing } from '@editor-clone/undo';

export interface HeadlessEditorConfig extends EditorCreateConfig {
	/** Host-provided contenteditable mount. HeadlessEditor never replaces it. */
	readonly editableElement?: HTMLElement;
	/** Host-provided contenteditable mount options. */
	readonly mount?: HeadlessEditableMountOptions;
}

export interface HeadlessEditableAttachmentOptions {
	readonly ariaLabel?: string;
}

export type HeadlessEditableMountOptions = HeadlessEditableAttachmentOptions;

export interface HeadlessEditableAttachment {
	readonly element: HTMLElement;
	destroy(): void;
}

export type HeadlessUnsubscribe = () => void;

export interface HeadlessSubscribeOptions {
	readonly emitInitial?: boolean;
}

export interface HeadlessContentChangeEvent {
	readonly editor: HeadlessEditor;
	readonly data: string;
	readonly previousData: string | null;
}

export interface HeadlessSelectionChangeEvent {
	readonly editor: HeadlessEditor;
	readonly selection: model.DocumentSelection;
	readonly kind: 'initial' | 'range' | 'attribute';
}

export interface HeadlessCommandState {
	readonly name: string;
	readonly command: Command;
	readonly isEnabled: boolean;
	readonly value: unknown;
}

export interface HeadlessCommandStateChangeEvent extends HeadlessCommandState {
	readonly editor: HeadlessEditor;
}

interface DomEventBinding {
	readonly type: string;
	readonly handler: (event: Event) => void;
}

const EDITABLE_MANAGED_ATTRIBUTES = [
	'contenteditable',
	'spellcheck',
	'role',
	'aria-multiline',
	'aria-label',
	'data-editor-clone-headless-mounted',
	'data-slate-editor',
] as const;

let domRuntimePromise: Promise<void> | null = null;

/**
 * Install a detached DOM runtime for Node/headless callers.
 *
 * Browser hosts already provide the required DOM primitives. Server-side hosts
 * do not, but the editor data pipeline still sanitizes and parses HTML through
 * DOMParser. Keeping this shim in the headless package makes HeadlessEditor,
 * JSON round-trips, and static rendering work without asking every consumer to
 * remember test-environment globals.
 */
export async function installHeadlessDomRuntime(): Promise<void> {
	if (typeof DOMParser !== 'undefined' && typeof HTMLElement !== 'undefined') return;
	if (!domRuntimePromise) {
		domRuntimePromise = (async () => {
			const { Window } = await import('happy-dom');
			const window = new Window();
			const globals = globalThis as unknown as Record<string, unknown>;
			Object.assign(globals, {
				window,
				document: window.document,
				HTMLElement: window.HTMLElement,
				SVGElement: window.SVGElement,
				HTMLInputElement: window.HTMLInputElement,
				KeyboardEvent: window.KeyboardEvent,
				InputEvent: window.InputEvent,
				CompositionEvent: window.CompositionEvent,
				MouseEvent: window.MouseEvent,
				DataTransfer: window.DataTransfer,
				ClipboardEvent: window.ClipboardEvent,
				DOMParser: window.DOMParser,
				Node: window.Node,
				Element: window.Element,
				Text: window.Text,
				Document: window.Document,
				DocumentFragment: window.DocumentFragment,
				Event: window.Event,
				CustomEvent: window.CustomEvent,
				MutationObserver: window.MutationObserver,
			});
		})();
	}
	await domRuntimePromise;
}

/** Default editing/data plugins for a toolbar-free editor runtime. */
export const HEADLESS_EDITOR_DEFAULT_PLUGINS: ReadonlyArray<PluginConstructor> = [
	ParagraphEditing,
	BoldEditing,
	ItalicEditing,
	UnderlineEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	CodeEditing,
	UndoEditing,
	Typing,
	Enter,
];

/**
 * Toolbar-free editor runtime for host frameworks and custom UI shells.
 *
 * The class owns the model/data/conversion/command stack but does not create a
 * toolbar, wrapper, component factory, or Classic UI view. A host can either use
 * it as a pure data/model runtime or call {@link HeadlessEditor.attachEditable} with an
 * existing DOM element to enable browser input observers.
 */
export default class HeadlessEditor extends Editor {
	private _domConverter: view.DomConverter | null = null;
	private _renderer: view.Renderer | null = null;
	private readonly _observers: view.Observer[] = [];
	private _editableElement: HTMLElement | null = null;
	private readonly _domBindings: DomEventBinding[] = [];
	private _keydownForwarder: ((info: unknown, ...args: unknown[]) => void) | null = null;
	private _previousEditableAttributes: Partial<
		Record<(typeof EDITABLE_MANAGED_ATTRIBUTES)[number], string | null>
	> | null = null;

	constructor(config: HeadlessEditorConfig = {}) {
		super(config);
		if (config.plugins) {
			this.config.set('plugins', config.plugins);
		}
	}

	static async create(
		sourceElementOrData: HTMLElement | string | HeadlessEditorConfig = {},
		config: HeadlessEditorConfig = {},
	): Promise<HeadlessEditor> {
		await installHeadlessDomRuntime();
		let mergedConfig: HeadlessEditorConfig = { ...config };
		let initialData = config.initialData ?? '';
		let hasExplicitInitialData = Object.hasOwn(config, 'initialData');
		let editableElement = config.editableElement ?? null;

		if (typeof sourceElementOrData === 'string') {
			initialData = sourceElementOrData;
			hasExplicitInitialData = true;
		} else if (sourceElementOrData instanceof HTMLElement) {
			if (!hasExplicitInitialData) initialData = sourceElementOrData.innerHTML.trim();
			editableElement = sourceElementOrData;
		} else {
			mergedConfig = { ...sourceElementOrData, ...config };
			initialData = mergedConfig.initialData ?? initialData;
			hasExplicitInitialData = Object.hasOwn(mergedConfig, 'initialData');
			editableElement = mergedConfig.editableElement ?? editableElement;
		}

		if (!mergedConfig.plugins) {
			mergedConfig = { ...mergedConfig, plugins: HEADLESS_EDITOR_DEFAULT_PLUGINS };
		}

		const editor = new HeadlessEditor({ ...mergedConfig, initialData });
		await editor._bootstrap(mergedConfig.plugins ?? HEADLESS_EDITOR_DEFAULT_PLUGINS);

		if (editableElement) {
			editor.attachEditable(editableElement, {
				...mergedConfig.mount,
				ariaLabel: mergedConfig.mount?.ariaLabel ?? (mergedConfig.ariaLabel as string | undefined),
			});
		}

		return editor;
	}

	get editableElement(): HTMLElement | null {
		return this._editableElement;
	}

	get isEditableMounted(): boolean {
		return this._editableElement !== null;
	}

	subscribeToContentChanges(
		callback: (event: HeadlessContentChangeEvent) => void,
		options: HeadlessSubscribeOptions = {},
	): HeadlessUnsubscribe {
		let previousData = this.getData();
		const emit = (): void => {
			const data = this.getData();
			callback({ editor: this, data, previousData });
			previousData = data;
		};
		const handler = (): void => emit();

		this.model.on('change:data', handler);
		if (options.emitInitial) {
			callback({ editor: this, data: previousData, previousData: null });
		}

		return () => {
			this.model.off('change:data', handler);
		};
	}

	subscribeToSelectionChanges(
		callback: (event: HeadlessSelectionChangeEvent) => void,
		options: HeadlessSubscribeOptions = {},
	): HeadlessUnsubscribe {
		const emit = (kind: HeadlessSelectionChangeEvent['kind']): void => {
			callback({ editor: this, selection: this.model.selection, kind });
		};
		const rangeHandler = (): void => emit('range');
		const attributeHandler = (): void => emit('attribute');

		this.model.selection.on('change:range', rangeHandler);
		this.model.selection.on('change:attribute', attributeHandler);
		if (options.emitInitial) {
			emit('initial');
		}

		return () => {
			this.model.selection.off('change:range', rangeHandler);
			this.model.selection.off('change:attribute', attributeHandler);
		};
	}

	getCommandState(name: string): HeadlessCommandState | null {
		const command = this.commands.get(name);
		if (!command) return null;
		return { name, command, isEnabled: command.isEnabled, value: command.value };
	}

	subscribeToCommandState(
		name: string,
		callback: (event: HeadlessCommandStateChangeEvent) => void,
		options: HeadlessSubscribeOptions = {},
	): HeadlessUnsubscribe {
		const command = this.commands.get(name);
		if (!command) {
			return () => {};
		}
		const emit = (): void => {
			callback({ editor: this, name, command, isEnabled: command.isEnabled, value: command.value });
		};

		command.on('change:isEnabled', emit);
		command.on('change:value', emit);
		if (options.emitInitial) {
			emit();
		}

		return () => {
			command.off('change:isEnabled', emit);
			command.off('change:value', emit);
		};
	}

	attachEditable(element: HTMLElement, options: HeadlessEditableAttachmentOptions = {}): HeadlessEditableAttachment {
		if (this._editableElement === element) {
			return this._createAttachment(element);
		}
		this.detachEditable();

		this._editableElement = element;
		this._previousEditableAttributes = Object.fromEntries(
			EDITABLE_MANAGED_ATTRIBUTES.map(name => [name, element.getAttribute(name)]),
		);
		element.setAttribute('contenteditable', 'true');
		element.setAttribute('spellcheck', 'false');
		element.setAttribute('data-editor-clone-headless-mounted', 'true');
		element.setAttribute('data-slate-editor', 'true');

		const viewDoc = this.editing.view;
		const domConverter = new view.DomConverter(viewDoc);
		const renderer = new view.Renderer(domConverter, viewDoc);
		this._domConverter = domConverter;
		this._renderer = renderer;

		viewDoc.attachRenderer(renderer);
		renderer.attachTo(element);

		const ariaLabel = options.ariaLabel ?? (this.config.get('ariaLabel') as string | undefined);
		if (ariaLabel) {
			element.setAttribute('aria-label', ariaLabel);
		}

		const observers = [
			new view.KeyObserver(viewDoc),
			new view.InputObserver(viewDoc, domConverter),
			new view.CompositionObserver(viewDoc, renderer),
			new view.FocusObserver(viewDoc),
			new view.SelectionObserver(viewDoc, domConverter),
			new view.MobileSelectionObserver(viewDoc),
			new view.TouchObserver(viewDoc),
			new view.MouseObserver(viewDoc),
		];

		for (const observer of observers) {
			viewDoc.addObserver(observer);
			observer.observe(element);
			this._observers.push(observer);
		}

		this._keydownForwarder = (_evt, ...args) => {
			this.keystrokes.press(args[0] as KeyboardEvent);
		};
		this.listenTo(viewDoc, 'keydown', this._keydownForwarder);

		for (const type of ['paste', 'copy', 'cut', 'dragstart', 'dragover', 'dragleave', 'drop', 'dragend']) {
			const handler = (event: Event) => {
				viewDoc.fire(type, event);
			};
			element.addEventListener(type, handler);
			this._domBindings.push({ type, handler });
		}

		this.editing.forceRender();
		return this._createAttachment(element);
	}

	detachEditable(): void {
		const element = this._editableElement;
		if (!element) return;

		for (const { type, handler } of this._domBindings) {
			element.removeEventListener(type, handler);
		}
		this._domBindings.length = 0;

		if (this._keydownForwarder) {
			this.stopListening(this.editing.view, 'keydown', this._keydownForwarder);
			this._keydownForwarder = null;
		}

		const viewDoc = this.editing.view;
		for (const observer of this._observers) {
			viewDoc.removeObserver(observer);
		}
		this._observers.length = 0;

		if (this._renderer) {
			viewDoc.detachRenderer(this._renderer);
		}

		for (const name of EDITABLE_MANAGED_ATTRIBUTES) {
			this._restoreEditableAttribute(element, name);
		}
		this._previousEditableAttributes = null;
		this._renderer = null;
		this._domConverter = null;
		this._editableElement = null;
	}

	override async destroy(): Promise<void> {
		this.detachEditable();
		this.fire('destroy');
		await super.destroy();
	}

	private _restoreEditableAttribute(element: HTMLElement, name: (typeof EDITABLE_MANAGED_ATTRIBUTES)[number]): void {
		const previousValue = this._previousEditableAttributes?.[name] ?? null;
		if (previousValue === null) {
			element.removeAttribute(name);
			return;
		}
		element.setAttribute(name, previousValue);
	}

	private _createAttachment(element: HTMLElement): HeadlessEditableAttachment {
		return {
			element,
			destroy: () => {
				if (this._editableElement === element) {
					this.detachEditable();
				}
			},
		};
	}
}
