// SPDX-License-Identifier: MIT

import {
	sanitizeDiagnosticOperation,
	sanitizeDiagnosticValue,
	serializeDiagnosticError,
	type DiagnosticBugReport,
	type DiagnosticJsonValue,
	type DiagnosticOperationSnapshot,
} from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';
import type { DiagnosticsCommandSnapshot, DiagnosticsConfig, DiagnosticsSelectionSnapshot } from './types.js';

export class DiagnosticsRecorder {
	private readonly _recentOperations: DiagnosticOperationSnapshot[] = [];
	private readonly _reports: DiagnosticBugReport[] = [];
	private _activeCommand: DiagnosticsCommandSnapshot | null = null;

	constructor(
		private readonly _editor: Editor,
		private readonly _config: Required<
			Pick<DiagnosticsConfig, 'enabled' | 'maxOperations' | 'captureDocumentText' | 'includeStack'>
		> &
			Omit<DiagnosticsConfig, 'enabled' | 'maxOperations' | 'captureDocumentText' | 'includeStack'>,
	) {}

	get reports(): readonly DiagnosticBugReport[] {
		return this._reports;
	}

	get lastReport(): DiagnosticBugReport | null {
		return this._reports.at(-1) ?? null;
	}

	recordChange(payload: model.ChangeDataPayload): void {
		if (!this._config.enabled) return;
		const commandName = this._activeCommand?.name;
		for (const operation of payload.operations) {
			this._recentOperations.push(sanitizeDiagnosticOperation(operation, this._config, commandName));
		}
		while (this._recentOperations.length > this._config.maxOperations) this._recentOperations.shift();
	}

	runCommand(name: string, args: readonly unknown[], runner: () => unknown): unknown {
		if (!this._config.enabled) return runner();
		const previous = this._activeCommand;
		const command = this._commandSnapshot(name, args);
		let pendingAsyncCommand = false;
		this._activeCommand = command;
		try {
			const result = runner();
			if (isPromiseLike(result)) {
				pendingAsyncCommand = true;
				return result
					.catch((error: unknown) => {
						this.capture(error, command);
						throw error;
					})
					.finally(() => {
						this._activeCommand = previous;
					});
			}
			return result;
		} catch (error) {
			this.capture(error, command);
			throw error;
		} finally {
			if (!pendingAsyncCommand) this._activeCommand = previous;
		}
	}

	capture(error: unknown, command = this._activeCommand ?? undefined, extraContext?: unknown): DiagnosticBugReport {
		const report = this.createBugReport(error, command, extraContext);
		this._reports.push(report);
		this._config.onReport?.(report);
		return report;
	}

	createBugReport(
		error: unknown,
		command = this._activeCommand ?? undefined,
		extraContext?: unknown,
	): DiagnosticBugReport {
		const rootNames = this._editor.model.getRootNames();
		const integratorContext = this._config.context?.();
		const context = mergeContext(integratorContext, extraContext, this._config);
		return {
			schemaVersion: 1,
			reportId: this._config.idFactory?.() ?? `diag-${Date.now().toString(36)}`,
			createdAt: new Date(this._config.now?.() ?? Date.now()).toISOString(),
			source: 'editor-clone',
			editor: {
				modelVersion: this._editor.model.version,
				rootNames,
				markerCount: [...this._editor.model.markers.getAll()].length,
			},
			...(command ? { command } : {}),
			selection: this._selectionSnapshot() as unknown as DiagnosticJsonValue,
			recentOperations: [...this._recentOperations],
			error: serializeDiagnosticError(error, this._config),
			...(context === undefined ? {} : { context }),
		};
	}

	private _commandSnapshot(name: string, args: readonly unknown[]): DiagnosticsCommandSnapshot {
		return {
			name,
			...(args.length > 0 ? { args: sanitizeDiagnosticValue(args, this._config, ['commandArgs']) } : {}),
		};
	}

	private _selectionSnapshot(): DiagnosticsSelectionSnapshot {
		const selection = this._editor.model.selection;
		const attributes = [...selection.getAttributes()];
		return {
			ranges: sanitizeDiagnosticValue(
				[...selection.getRanges()].map(range => model.operation.rangeToJSON(range)),
				{
					...this._config,
					captureDocumentText: true,
				},
			),
			isBackward: selection.isBackward,
			attributeKeys: attributes.map(([key]) => key).sort(),
			...(this._config.captureDocumentText
				? { attributes: sanitizeDiagnosticValue(Object.fromEntries(attributes), this._config) }
				: {}),
		};
	}
}

function mergeContext(
	integratorContext: DiagnosticJsonValue | Record<string, unknown> | undefined,
	extraContext: unknown,
	config: DiagnosticsConfig,
): DiagnosticJsonValue | undefined {
	if (integratorContext === undefined && extraContext === undefined) return undefined;
	return sanitizeDiagnosticValue(
		{
			...(integratorContext === undefined ? {} : { integrator: integratorContext }),
			...(extraContext === undefined ? {} : { extra: extraContext }),
		},
		config,
		['context'],
	);
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
	return (
		typeof value === 'object' &&
		value !== null &&
		'then' in value &&
		typeof (value as { then: unknown }).then === 'function'
	);
}
