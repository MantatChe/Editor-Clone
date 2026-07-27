// SPDX-License-Identifier: MIT

import { EditorCloneError, Locale, Observable, type TranslationValues, type TranslationsMap } from '@editor-clone/utils';
import { DEFAULT_LOCALE_OPTIONS, normalizeLanguageConfig, type LanguageConfigInput } from './locale/index.js';
import type { LocaleOptions } from '@editor-clone/utils';
import { controller, conversion, model } from '@editor-clone/engine';
import type { PluginConstructor } from './plugin.js';
import type Command from './command.js';
import Config from './config.js';
import PluginCollection from './plugincollection.js';
import CommandCollection from './commandcollection.js';
import EditingKeystrokeHandler from './editingkeystrokehandler.js';
import type Context from './context.js';
import type { DataControllerContract, EditingControllerContract } from './controllercontracts.js';
import type { PluginIdentifier } from './plugincollection.js';
import Formatter, {
	type FormatChangedOptions,
	type FormatChangedUnsubscribe,
	type FormatChangesCallback,
} from './formatter.js';

export interface EditorCreateConfig {
	readonly plugins?: ReadonlyArray<PluginConstructor>;
	readonly removePlugins?: ReadonlyArray<PluginIdentifier>;
	readonly context?: Context;
	readonly initialData?: string;
	readonly language?: LanguageConfigInput;
	readonly translations?: TranslationsMap;
	readonly [key: string]: unknown;
}

export type EditorConfig = EditorCreateConfig;

export interface EditorSetDataOptions {
	/** Treat input as plain text and project line endings as `<br>` elements. */
	readonly convertNewlinesToBr?: boolean;
	/** Whether replacing editor data should create an undo step. Defaults to true. */
	readonly isUndoable?: boolean;
}

interface EditorConstructorWithDefaults {
	readonly defaultConfig?: EditorCreateConfig;
}

type EditorState = 'constructed' | 'initializing' | 'ready' | 'destroyed';

/**
 * Abstract editor orchestrating model, view, plugins, and commands.
 *
 * Lifecycle: construct → resolve plugins → `init` → `afterInit` → `'ready'` → `destroy`.
 *
 * Concrete editor types (ClassicEditor, etc.) provide their own `create()` factory.
 */
export default abstract class Editor extends Observable {
	readonly model: model.Document;
	readonly conversion: conversion.Conversion;
	readonly data: DataControllerContract;
	readonly editing: EditingControllerContract;
	readonly commands: CommandCollection = new CommandCollection();
	readonly plugins: PluginCollection = new PluginCollection();
	readonly config: Config = new Config();
	readonly keystrokes: EditingKeystrokeHandler;
	readonly locale: Locale;
	readonly t: (message: string, values?: TranslationValues) => string;
	readonly context: Context | null;
	/** Effective command/model-format observer, including root/select-all ranges. */
	readonly formatter: Formatter;

	private _state: EditorState = 'constructed';
	private _commandRefreshBound = false;
	private _commandRefreshScheduled = false;
	private readonly _readOnlyModeLocks = new Set<string>();

	constructor(config: EditorCreateConfig = {}) {
		super();

		const effectiveConfig = mergeEditorConfig(readEditorDefaultConfig(this.constructor), config);
		const { plugins: _plugins, context, initialData, language, translations, ...rest } = effectiveConfig;
		this.context = context ?? null;

		this.config.define({
			plugins: [],
			removePlugins: [],
			initialData: '',
			language: DEFAULT_LOCALE_OPTIONS satisfies LocaleOptions,
			/**
			 * Reserved for P0-S10/P0-S12 UI wiring — semantics not active in headless core.
			 */
			ariaLabel: undefined,
			placeholder: undefined,
			readOnly: false,
			translations: undefined,
		});

		if (Object.keys(rest).length > 0) {
			this.config.set(rest);
		}
		if (initialData !== undefined) {
			this.config.set('initialData', initialData);
		}
		if (_plugins !== undefined) {
			this.config.set('plugins', _plugins);
		}
		if (language !== undefined) {
			this.config.set('language', language);
		}
		if (translations !== undefined) {
			this.config.set('translations', translations);
		}

		const localeOptions = normalizeLanguageConfig(
			withTopLevelTranslations(
				this.config.get('language') as LanguageConfigInput,
				this.config.get('translations'),
			),
		);
		this.config.set('language', localeOptions);
		this.locale = new Locale(localeOptions);
		this.t = (message, values) => this.locale.t(message, values);
		this.set('isReadOnly', Boolean(this.config.get('readOnly')), { silent: true });
		this.on('change:isReadOnly', () => this._syncReadOnlyCommandLocks());

		this.model = this._createModel();
		this.listenTo(this.model, 'change:data', (_info, ...args) => {
			// Framework adapters listen on the editor instance rather than on the
			// model. Preserve the model payload while forwarding the public event.
			this.fire('change:data', ...args);
		});
		this.conversion = new conversion.Conversion();
		this.data = new controller.DataController(this.model, this.conversion, undefined, {
			inputLimits: this.config.get('data') as controller.DataControllerOptions['inputLimits'],
		});
		this.editing = new controller.EditingController(this.model, this.conversion);
		this.keystrokes = new EditingKeystrokeHandler(this);
		this.formatter = new Formatter(this);
	}

	protected _createModel(): model.Document {
		const doc = new model.Document();
		doc.createRoot();
		return doc;
	}

	/**
	 * Bootstrap plugins, controllers, and command refresh hooks.
	 * Called by concrete `create()` implementations.
	 *
	 * Ordering (intentional deviation from architecture diagram):
	 * 1. `plugins.init()` — register converters and commands.
	 * 2. `_bindCommandRefresh()` — subscribe to model/selection changes.
	 * 3. `data.init()` / `editing.init()` — hydrate model and render editing view.
	 * 4. `plugins.afterInit()` — cross-plugin wiring against a live document.
	 *
	 * On failure, `destroy()` rolls back partial state before rethrowing.
	 */
	protected async _bootstrap(pluginConstructors?: ReadonlyArray<PluginConstructor>): Promise<void> {
		if (this._state !== 'constructed') return;
		this._state = 'initializing';

		try {
			const plugins =
				pluginConstructors ??
				(this.config.get('plugins') as ReadonlyArray<PluginConstructor> | undefined) ??
				[];

			await this.plugins.init(this, plugins, {
				removePlugins: this.config.get('removePlugins') as ReadonlyArray<PluginIdentifier> | undefined,
			});
			this._bindCommandRefresh();

			const initialData = this.config.get('initialData') as string | undefined;
			this.data.init(initialData);
			this.editing.init();

			await this.plugins.afterInit();

			this.config.freeze();
			this._state = 'ready';
			this.fire('ready');
		} catch (error) {
			await this.destroy();
			throw error;
		}
	}

	get isReady(): boolean {
		return this._state === 'ready';
	}

	get isReadOnly(): boolean {
		return Boolean(this.get('isReadOnly'));
	}

	set isReadOnly(value: boolean) {
		this.set('isReadOnly', Boolean(value));
	}

	enableReadOnlyMode(lockId: string): void {
		this._assertNotDestroyed('enableReadOnlyMode');
		const normalizedLockId = normalizeReadOnlyLockId(lockId);
		this._readOnlyModeLocks.add(normalizedLockId);
		this.set('isReadOnly', true);
	}

	disableReadOnlyMode(lockId: string): void {
		this._assertNotDestroyed('disableReadOnlyMode');
		const normalizedLockId = normalizeReadOnlyLockId(lockId);
		this._readOnlyModeLocks.delete(normalizedLockId);
		if (this._readOnlyModeLocks.size === 0) {
			this.set('isReadOnly', false);
		}
	}

	addCommand(name: string, command: Command): void {
		this._assertNotDestroyed('addCommand');
		this.commands.add(name, command);
		command.editor = this;
		if (this.isReadOnly && command.affectsData !== false) command.forceDisabled('readOnly');
		command.refresh();
	}

	/**
	 * Execute a registered command by name.
	 *
	 * @throws `CompositionGuardError` when the editing view is composing (IME).
	 */
	execute(name: string, ...args: unknown[]): unknown {
		this._assertNotDestroyed('execute');
		if (this.editing.view.isComposing) {
			throw new controller.CompositionGuardError('execute');
		}
		const command = this.commands.get(name);
		command?.refresh();
		const wasEnabled = command?.isEnabled === true;
		const valueBefore = command?.value;
		const result = this.commands.execute(name, ...args);
		if (command && wasEnabled) {
			command.refresh();
			this.fire('command:executed', {
				name,
				args: [...args],
				valueBefore,
				valueAfter: command.value,
			});
		}
		return result;
	}

	setData(data: string, options: EditorSetDataOptions = {}): void {
		this._assertNotDestroyed('setData');
		const prepared = options.convertNewlinesToBr ? plainTextWithBreaksToHtml(data) : data;
		this.data.set(prepared, { isUndoable: options.isUndoable ?? true });
	}

	appendData(data: string): void {
		this._assertNotDestroyed('appendData');
		if (!data) return;
		const root = this.model.getRoot('main');
		if (!root) return;
		this.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root, 'end'));
		});
		this.data.insertHtml(data);
	}

	getData(options?: controller.DataControllerGetOptions): string {
		this._assertNotDestroyed('getData');
		const configuredEntityEncoding =
			this.config.get('entityEncoding') ?? this.config.get('entity_encoding');
		const effectiveOptions =
			options?.format === undefined && configuredEntityEncoding === 'raw'
				? { ...options, format: 'raw' as const }
				: options;
		return this.data.get(effectiveOptions);
	}

	/**
	 * Observe one or multiple effective formatting states.
	 *
	 * This delegates to {@link Formatter.subscribe}; it is available on every
	 * editor type instead of requiring a DOM adapter.
	 */
	subscribeToFormatChanges(
		names: string | readonly string[],
		callback: FormatChangesCallback,
		options: FormatChangedOptions = {},
	): FormatChangedUnsubscribe {
		this._assertNotDestroyed('subscribeToFormatChanges');
		return this.formatter.subscribe(names, callback, options);
	}

	/**
	 * Tear down plugins, commands, keystrokes, and editor-owned listeners.
	 *
	 * DOM observers (e.g. composition) on a mounted editor must be destroyed
	 * before calling this method — see P0-S12 `ClassicEditor.destroy()`.
	 */
	async destroy(): Promise<void> {
		if (this._state === 'destroyed') return;
		this._state = 'destroyed';

		await this.plugins.destroy();

		for (const [, command] of this.commands) {
			command.editor = null;
			command.destroy();
		}
		this.commands.clear();

		this.keystrokes.destroy();
		this.formatter.destroy();
		this.editing.destroy();
		this.stopListening();
	}

	/**
	 * Coalesce command refresh to one microtask per model batch.
	 *
	 * @see https://w3c.github.io/editing/docs/editing.html — command availability tracks document and selection state
	 * @see https://dom.spec.whatwg.org/#concept-event-fire — `change:data` / `change:range` observable notifications batch within a microtask checkpoint
	 */
	private _bindCommandRefresh(): void {
		if (this._commandRefreshBound) return;
		this._commandRefreshBound = true;

		const scheduleRefresh = (_info: unknown, ...args: unknown[]): void => {
			const activeChange =
				(
					this.model as { getActiveChangeOptions?: () => Readonly<model.DocumentChangeOptions> | null }
				).getActiveChangeOptions?.() ?? undefined;
			const payload = (args[0] as model.ChangeDataPayload | undefined) ?? activeChange;
			if (this._state === 'destroyed') return;
			if (this._commandRefreshScheduled) return;
			this._commandRefreshScheduled = true;
			const run = () => {
				if (this._state === 'destroyed') return;
				this._commandRefreshScheduled = false;
				for (const [, command] of this.commands) {
					command.refresh();
				}
			};
			if (this._shouldDeferCommandRefresh(payload)) {
				setTimeout(run, 0);
			} else {
				queueMicrotask(run);
			}
		};

		this.listenTo(this.model, 'change:data', scheduleRefresh);
		this.listenTo(this.model.selection, 'change:range', scheduleRefresh);
		this.listenTo(this.model.selection, 'change:attribute', scheduleRefresh);
	}

	private _shouldDeferCommandRefresh(
		payload: model.ChangeDataPayload | Readonly<model.DocumentChangeOptions> | undefined,
	): boolean {
		if (!payload?.inputText) return false;
		const root = this.model.getRoot('main');
		if (!root) return false;
		if (root.childCount > 100) return true;
		const selectionPosition = this.model.selection.getFirstPosition();
		const selectedBlock = selectionPosition ? findTopLevelSelectionElement(selectionPosition, root) : null;
		return Boolean(selectedBlock && selectedBlock.childCount > 100);
	}

	private _syncReadOnlyCommandLocks(): void {
		for (const [, command] of this.commands) {
			if (this.isReadOnly && command.affectsData !== false) command.forceDisabled('readOnly');
			else command.clearForceDisabled('readOnly');
		}
	}

	private _assertNotDestroyed(operation: string): void {
		if (this._state !== 'destroyed') return;
		throw new EditorCloneError('core:editor-destroyed', { operation });
	}
}

function plainTextWithBreaksToHtml(data: string): string {
	const normalized = data.replace(/\r\n?/g, '\n');
	const escaped = normalized
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
	return `<p>${escaped.replace(/\n/g, '<br>')}</p>`;
}


function readEditorDefaultConfig(ctor: Function): EditorCreateConfig {
	const value = (ctor as unknown as EditorConstructorWithDefaults).defaultConfig;
	return isPlainEditorConfigObject(value) ? (value as EditorCreateConfig) : {};
}

function mergeEditorConfig(base: EditorCreateConfig, override: EditorCreateConfig): EditorCreateConfig {
	const result: Record<string, unknown> = { ...(base as Record<string, unknown>) };
	for (const [key, value] of Object.entries(override as Record<string, unknown>)) {
		const existing = result[key];
		result[key] = isPlainEditorConfigObject(existing) && isPlainEditorConfigObject(value) ? mergeEditorConfig(existing, value) : value;
	}
	return result as EditorCreateConfig;
}

function withTopLevelTranslations(language: LanguageConfigInput, translations: unknown): LanguageConfigInput {
	if (!isTranslationsMap(translations)) return language;
	if (typeof language === 'string') {
		return { uiLanguage: language, contentLanguage: language, translations };
	}
	if (isPlainEditorConfigObject(language)) {
		return {
			...(language as Record<string, unknown>),
			translations: {
				...(isTranslationsMap((language as { readonly translations?: unknown }).translations)
					? (language as { readonly translations: TranslationsMap }).translations
					: {}),
				...translations,
			},
		} as LanguageConfigInput;
	}
	return { translations };
}

function isTranslationsMap(value: unknown): value is TranslationsMap {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainEditorConfigObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

function normalizeReadOnlyLockId(lockId: string): string {
	if (typeof lockId === 'string' && lockId.trim()) return lockId;
	throw new EditorCloneError('core:invalid-read-only-lock-id', { lockId });
}

function findTopLevelSelectionElement(
	position: model.Position,
	root: model.Element | model.DocumentFragment,
): model.Element | null {
	let current: model.Element | model.DocumentFragment | null | undefined = position.parent;
	while (current instanceof model.Element && current.parent && current.parent !== root) {
		current = current.parent;
	}
	return current instanceof model.Element ? current : null;
}
