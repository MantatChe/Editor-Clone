// SPDX-License-Identifier: MIT

export type WatchdogState = 'initializing' | 'ready' | 'destroying' | 'destroyed' | 'crashed';

export interface WatchdogEmitterLike {
	on(event: string, callback: (...args: unknown[]) => void): void;
	off(event: string, callback: (...args: unknown[]) => void): void;
}

export interface WatchdogEditorLike {
	readonly model?: WatchdogEmitterLike;
	getData?(): string;
	destroy(): void | Promise<void>;
}

export type WatchdogEditorCreator<TEditor extends WatchdogEditorLike, TConfig = unknown> = (
	config?: TConfig,
) => TEditor | Promise<TEditor>;

export interface EditorWatchdogCreateOptions<TConfig = unknown> {
	readonly config?: TConfig;
}

export interface EditorWatchdogSavedData {
	readonly data: string;
	readonly savedAt: number;
}

export interface EditorWatchdogSavedOperations {
	readonly operations: readonly unknown[];
	readonly savedAt: number;
}

/**
 * Minimal editor watchdog that keeps a last-known data snapshot and guarantees
 * data-change listeners are detached before editor destruction begins.
 */
export class EditorWatchdog<TEditor extends WatchdogEditorLike, TConfig = unknown> {
	private readonly _creator: WatchdogEditorCreator<TEditor, TConfig>;
	private _editor: TEditor | null = null;
	private _state: WatchdogState = 'destroyed';
	private _lastSavedData: EditorWatchdogSavedData | null = null;
	private _lastSavedOperations: EditorWatchdogSavedOperations | null = null;
	private _unbindDataListener: (() => void) | null = null;
	private _initializingEditor: Promise<TEditor> | null = null;
	private _pendingDestroy: Promise<void> | null = null;

	constructor(creator: WatchdogEditorCreator<TEditor, TConfig>) {
		this._creator = creator;
	}

	get editor(): TEditor | null {
		return this._editor;
	}

	get state(): WatchdogState {
		return this._state;
	}

	get lastSavedData(): EditorWatchdogSavedData | null {
		return this._lastSavedData;
	}

	get lastSavedOperations(): EditorWatchdogSavedOperations | null {
		return this._lastSavedOperations
			? {
					operations: [...this._lastSavedOperations.operations],
					savedAt: this._lastSavedOperations.savedAt,
				}
			: null;
	}

	async create(options: EditorWatchdogCreateOptions<TConfig> = {}): Promise<TEditor> {
		if (this._state !== 'destroyed') await this.destroy();
		this._state = 'initializing';
		const initializingEditor = Promise.resolve(this._creator(options.config));
		this._initializingEditor = initializingEditor;
		try {
			const editor = await initializingEditor;
			if (this._state !== 'initializing') {
				await this._pendingDestroy;
				throw new Error('watchdog:create-cancelled');
			}
			this._editor = editor;
			this._state = 'ready';
			this._bindDataListener(editor);
			this._save(editor);
			return editor;
		} catch (error) {
			if ((this._state as WatchdogState) !== 'destroyed') {
				this._state = 'crashed';
			}
			throw error;
		} finally {
			if (this._initializingEditor === initializingEditor) {
				this._initializingEditor = null;
			}
		}
	}

	async destroy(): Promise<void> {
		if (this._state === 'destroyed') return;
		if (this._state === 'initializing' && this._initializingEditor) {
			if (!this._pendingDestroy) {
				const initializingEditor = this._initializingEditor;
				this._state = 'destroying';
				this._pendingDestroy = (async () => {
					try {
						const editor = await initializingEditor;
						await editor.destroy();
					} finally {
						this._editor = null;
						this._unbindDataListener = null;
						this._state = 'destroyed';
						this._pendingDestroy = null;
					}
				})();
			}
			await this._pendingDestroy;
			return;
		}
		const editor = this._editor;
		this._state = 'destroying';
		this._unbindDataListener?.();
		this._unbindDataListener = null;
		this._editor = null;
		try {
			await editor?.destroy();
		} finally {
			this._state = 'destroyed';
		}
	}

	protected _save(editor: TEditor): void {
		if (this._state !== 'ready') return;
		this._lastSavedData = {
			data: editor.getData?.() ?? '',
			savedAt: Date.now(),
		};
	}

	protected _saveOperations(operations: readonly unknown[]): void {
		if (this._state !== 'ready') return;
		this._lastSavedOperations = {
			operations: [...operations],
			savedAt: Date.now(),
		};
	}

	private _bindDataListener(editor: TEditor): void {
		if (!editor.model) return;
		const onChangeData = (...args: unknown[]) => {
			if (this._state !== 'ready') return;
			const operations = extractOperationsFromChangeDataArgs(args);
			if (operations) {
				this._saveOperations(operations);
				return;
			}
			this._save(editor);
		};
		editor.model.on('change:data', onChangeData);
		this._unbindDataListener = () => editor.model?.off('change:data', onChangeData);
	}
}

function extractOperationsFromChangeDataArgs(args: readonly unknown[]): readonly unknown[] | null {
	for (const arg of args) {
		if (!arg || typeof arg !== 'object') continue;
		const operations = (arg as { readonly operations?: unknown }).operations;
		if (Array.isArray(operations)) return operations;
	}
	return null;
}
