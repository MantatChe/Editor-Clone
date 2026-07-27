// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';

export const DIAGNOSTICS_PLUGIN = 'Diagnostics';
export const DIAGNOSTICS_REPORT_FORMAT = 'editor-clone-diagnostics-report';
export const DIAGNOSTICS_REPORT_VERSION = 1;

export interface DiagnosticsConfig {
	readonly enabled?: boolean;
	readonly maxEntries?: number;
	readonly includeDocumentText?: boolean;
	readonly includeErrorStack?: boolean;
	readonly now?: () => string;
}

export interface DiagnosticOperationSummary {
	readonly type: string;
	readonly baseVersion: number | null;
	readonly keyCount: number;
}

export interface DiagnosticSelectionSnapshot {
	readonly isCollapsed: boolean;
	readonly isBackward: boolean;
	readonly ranges: readonly model.operation.SerializedRange[];
	readonly attributeKeys: readonly string[];
}

export interface DiagnosticEntry {
	readonly type: 'command' | 'model-change' | 'error';
	readonly at: string;
	readonly commandName?: string;
	readonly modelVersion: number;
	readonly selection: DiagnosticSelectionSnapshot;
	readonly operationSummaries?: readonly DiagnosticOperationSummary[];
	readonly error?: DiagnosticErrorSummary;
}

export interface DiagnosticErrorSummary {
	readonly name: string;
	readonly message: string;
	readonly code?: string;
	readonly stack?: string;
}

export interface DiagnosticsBugReport {
	readonly format: typeof DIAGNOSTICS_REPORT_FORMAT;
	readonly formatVersion: typeof DIAGNOSTICS_REPORT_VERSION;
	readonly generatedAt: string;
	readonly modelVersion: number;
	readonly selection: DiagnosticSelectionSnapshot;
	readonly recentEntries: readonly DiagnosticEntry[];
	readonly documentText?: string;
}

type ExecuteFunction = Editor['execute'];

type EditorWithWritableExecute = Editor & {
	execute: ExecuteFunction;
};

function readBoolean(value: unknown, fallback: boolean): boolean {
	return typeof value === 'boolean' ? value : fallback;
}

function readPositiveInteger(value: unknown, fallback: number): number {
	return Math.max(1, Math.floor(typeof value === 'number' && Number.isFinite(value) ? value : fallback));
}

function normalizeConfig(input: unknown): Required<DiagnosticsConfig> {
	const record = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
	return {
		enabled: readBoolean(record.enabled, true),
		maxEntries: readPositiveInteger(record.maxEntries, 50),
		includeDocumentText: readBoolean(record.includeDocumentText, false),
		includeErrorStack: readBoolean(record.includeErrorStack, false),
		now: typeof record.now === 'function' ? (record.now as () => string) : () => new Date().toISOString(),
	};
}

function summarizeError(error: unknown, includeStack: boolean): DiagnosticErrorSummary {
	const maybeRecord = typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {};
	const name =
		error instanceof Error ? error.name : typeof maybeRecord.name === 'string' ? maybeRecord.name : 'Error';
	const rawMessage = error instanceof Error ? error.message : String(error);
	const message = rawMessage.replace(/<[^>]*>/gu, '<redacted-html>').slice(0, 500);
	const code =
		typeof maybeRecord.code === 'string'
			? maybeRecord.code
			: typeof maybeRecord.id === 'string'
				? maybeRecord.id
				: undefined;
	return {
		name,
		message,
		...(code ? { code } : {}),
		...(includeStack && error instanceof Error && error.stack ? { stack: error.stack.slice(0, 4_000) } : {}),
	};
}

function summarizeOperations(operations: readonly model.operation.Operation[]): DiagnosticOperationSummary[] {
	return operations.map(operation => {
		const serialized = operation.toJSON() as unknown as Record<string, unknown>;
		const rawType = serialized.__type ?? serialized.type ?? operation.constructor.name;
		return {
			type: String(rawType),
			baseVersion: typeof serialized.baseVersion === 'number' ? serialized.baseVersion : null,
			keyCount: Object.keys(serialized).length,
		};
	});
}

export function captureSelectionSnapshot(editor: Editor): DiagnosticSelectionSnapshot {
	const selection = editor.model.selection;
	return {
		isCollapsed: selection.isCollapsed,
		isBackward: selection.isBackward,
		ranges: [...selection.getRanges()].map(range => model.operation.rangeToJSON(range)),
		attributeKeys: [...selection.getAttributes()].map(([key]) => key).sort(),
	};
}

/** Bounded diagnostics recorder used by the plugin and by host integrations. */
export class DiagnosticsRecorder {
	private readonly _entries: DiagnosticEntry[] = [];
	private readonly _config: Required<DiagnosticsConfig>;
	private _originalExecute: ExecuteFunction | null = null;

	constructor(
		readonly editor: Editor,
		config: DiagnosticsConfig = {},
	) {
		this._config = normalizeConfig(config);
	}

	get entries(): readonly DiagnosticEntry[] {
		return this._entries;
	}

	install(): void {
		if (!this._config.enabled || this._originalExecute) return;
		const editor = this.editor as EditorWithWritableExecute;
		this._originalExecute = editor.execute.bind(editor);
		editor.execute = ((commandName: string, ...args: unknown[]) => {
			this.recordCommand(commandName);
			try {
				return this._originalExecute!(commandName, ...args);
			} catch (error) {
				this.recordError(error, commandName);
				throw error;
			}
		}) as ExecuteFunction;
	}

	uninstall(): void {
		if (!this._originalExecute) return;
		(this.editor as EditorWithWritableExecute).execute = this._originalExecute;
		this._originalExecute = null;
	}

	recordCommand(commandName: string): void {
		this._push({
			type: 'command',
			at: this._config.now(),
			commandName,
			modelVersion: this.editor.model.version,
			selection: captureSelectionSnapshot(this.editor),
		});
	}

	recordModelChange(payload: model.ChangeDataPayload): void {
		this._push({
			type: 'model-change',
			at: this._config.now(),
			modelVersion: this.editor.model.version,
			selection: captureSelectionSnapshot(this.editor),
			operationSummaries: summarizeOperations(payload.operations),
		});
	}

	recordError(error: unknown, commandName?: string): void {
		this._push({
			type: 'error',
			at: this._config.now(),
			...(commandName ? { commandName } : {}),
			modelVersion: this.editor.model.version,
			selection: captureSelectionSnapshot(this.editor),
			error: summarizeError(error, this._config.includeErrorStack),
		});
	}

	createBugReport(): DiagnosticsBugReport {
		return {
			format: DIAGNOSTICS_REPORT_FORMAT,
			formatVersion: DIAGNOSTICS_REPORT_VERSION,
			generatedAt: this._config.now(),
			modelVersion: this.editor.model.version,
			selection: captureSelectionSnapshot(this.editor),
			recentEntries: [...this._entries],
			...(this._config.includeDocumentText ? { documentText: this.editor.getData() } : {}),
		};
	}

	private _push(entry: DiagnosticEntry): void {
		if (!this._config.enabled) return;
		this._entries.push(entry);
		while (this._entries.length > this._config.maxEntries) this._entries.shift();
	}
}

/** Optional plugin that records command, model-change, and error context. */
export default class Diagnostics extends Plugin {
	static override readonly pluginName = DIAGNOSTICS_PLUGIN;

	private _recorder: DiagnosticsRecorder | null = null;

	override afterInit(): void {
		const config = normalizeConfig(this.editor.config.get('diagnostics'));
		if (!config.enabled) return;
		const recorder = new DiagnosticsRecorder(this.editor, config);
		recorder.install();
		this.listenTo(this.editor.model, 'change:data', (_info, payload) => {
			recorder.recordModelChange(payload as model.ChangeDataPayload);
		});
		this._recorder = recorder;
	}

	get recorder(): DiagnosticsRecorder | null {
		return this._recorder;
	}

	createBugReport(): DiagnosticsBugReport | null {
		return this._recorder?.createBugReport() ?? null;
	}

	override destroy(): void {
		this._recorder?.uninstall();
		this._recorder = null;
		super.destroy();
	}
}
