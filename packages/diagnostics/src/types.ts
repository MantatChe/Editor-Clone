// SPDX-License-Identifier: MIT

import type { DiagnosticBugReport, DiagnosticJsonValue, DiagnosticSanitizerOptions } from '@editor-clone/core';

export interface DiagnosticsConfig extends DiagnosticSanitizerOptions {
	/** Disable all capture/wrapping while keeping the plugin loadable. Defaults to true. */
	readonly enabled?: boolean;
	/** Number of recent model operations retained in the report ring buffer. Defaults to 50. */
	readonly maxOperations?: number;
	/** Deterministic clock hook for tests/integrators. */
	readonly now?: () => number;
	/** Deterministic report id hook for tests/integrators. */
	readonly idFactory?: () => string;
	/** Extra integrator context. Values are sanitized with the same text policy as operations. */
	readonly context?: DiagnosticsContextProvider;
	/** Called whenever an error is captured into a report. */
	readonly onReport?: (report: DiagnosticBugReport) => void;
}

export type DiagnosticsContextProvider = () => DiagnosticJsonValue | Record<string, unknown> | undefined;

export interface DiagnosticsCommandSnapshot {
	readonly name: string;
	readonly args?: DiagnosticJsonValue;
}

export interface DiagnosticsSelectionSnapshot {
	readonly ranges: DiagnosticJsonValue;
	readonly isBackward: boolean;
	readonly attributeKeys: readonly string[];
	readonly attributes?: DiagnosticJsonValue;
}
