// SPDX-License-Identifier: MIT

import type { EditorCreateConfig } from '@editor-clone/core';
import { EMAIL_BASELINE_TOOLBAR_ITEMS, EMAIL_UNSUPPORTED_TOOLBAR_ITEMS } from './constants.js';

export interface EmailHelperConfig {
	/** Wrap data export in table/cell inline-style hooks. Defaults to true. */
	readonly exportInlineStyles?: boolean;
	/** Remove editor-owned `editor-*` classes during the data-processor export hook. Defaults to false. */
	readonly stripEditorClasses?: boolean;
	/** Disable commands that are unsuitable for a baseline email-composition mode. Defaults to false. */
	readonly disableUnsupportedCommands?: boolean;
	/** Apply the table baseline once the editor is ready. Defaults to false. */
	readonly applyOnInit?: boolean;
	/** Width applied to tables by the emailHelper command. Use null to leave widths unchanged. */
	readonly tableWidth?: string | null;
	/** Called whenever the command applies the baseline. */
	readonly onApply?: (report: EmailCompatibilityReport) => void;
}

export interface NormalizedEmailHelperConfig {
	readonly exportInlineStyles: boolean;
	readonly stripEditorClasses: boolean;
	readonly disableUnsupportedCommands: boolean;
	readonly applyOnInit: boolean;
	readonly tableWidth: string | null;
	readonly onApply: ((report: EmailCompatibilityReport) => void) | null;
}

export interface EmailCompatibilityReport {
	readonly tables: number;
	readonly plainOutputTables: number;
	readonly layoutTables: number;
	readonly widthTables: number;
}

export interface EmailEditorConfigPresetOptions {
	readonly toolbarItems?: readonly string[];
	readonly emailHelper?: EmailHelperConfig;
}

export type EmailEditorConfigPreset = Pick<
	EditorCreateConfig,
	'toolbar' | 'sourceEditing' | 'enhancedSourceEditing'
> & {
	readonly emailHelper: EmailHelperConfig;
};

/** Returns email-safe toolbar items by removing commands known to produce non-baseline email content. */
export function sanitizeEmailToolbarItems(items: readonly string[]): string[] {
	const unsupported = new Set<string>(EMAIL_UNSUPPORTED_TOOLBAR_ITEMS);
	const out: string[] = [];
	let previousWasSeparator = true;
	for (const item of items) {
		if (unsupported.has(item)) continue;
		const isSeparator = item === '|' || item === '-';
		if (isSeparator && previousWasSeparator) continue;
		out.push(item);
		previousWasSeparator = isSeparator;
	}
	while (out.length > 0 && (out[out.length - 1] === '|' || out[out.length - 1] === '-')) out.pop();
	return out;
}

/** Baseline editor config for email composition integrations. */
export function createEmailEditorConfig(options: EmailEditorConfigPresetOptions = {}): EmailEditorConfigPreset {
	return {
		toolbar: {
			items: sanitizeEmailToolbarItems(options.toolbarItems ?? EMAIL_BASELINE_TOOLBAR_ITEMS),
		},
		sourceEditing: { enabled: false },
		enhancedSourceEditing: { enabled: false },
		emailHelper: {
			exportInlineStyles: true,
			stripEditorClasses: true,
			disableUnsupportedCommands: true,
			applyOnInit: true,
			tableWidth: '100%',
			...(options.emailHelper ?? {}),
		},
	};
}

export function readEmailHelperConfig(raw: unknown): NormalizedEmailHelperConfig {
	const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
	return {
		exportInlineStyles: value.exportInlineStyles !== false,
		stripEditorClasses: value.stripEditorClasses === true,
		disableUnsupportedCommands: value.disableUnsupportedCommands === true,
		applyOnInit: value.applyOnInit === true,
		tableWidth: normalizeTableWidth(value.tableWidth),
		onApply:
			typeof value.onApply === 'function' ? (value.onApply as (report: EmailCompatibilityReport) => void) : null,
	};
}

function normalizeTableWidth(value: unknown): string | null {
	if (value === null) return null;
	if (typeof value !== 'string') return '100%';
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (/^(?:\d+(?:\.\d+)?(?:px|em|rem|%)|auto)$/i.test(trimmed)) return trimmed;
	return '100%';
}
