// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_INSERT_DATE_TIME_FORMATS } from './constants.js';
import { normalizeLocale, normalizeTimeZone, toValidDate } from './formatdatetime.js';

export interface InsertDateTimeFormat {
	readonly format: string;
	readonly label?: string;
}

export interface InsertDateTimeConfig {
	readonly enabled?: boolean;
	readonly formats?: readonly (string | InsertDateTimeFormat)[];
	readonly defaultFormat?: string;
	readonly locale?: string;
	readonly timeZone?: string;
	readonly buttonLabel?: string;
	readonly dateProvider?: () => Date | string | number;
}

export interface ResolvedInsertDateTimeConfig {
	readonly enabled: boolean;
	readonly formats: readonly Required<InsertDateTimeFormat>[];
	readonly defaultFormat: string;
	readonly locale: string;
	readonly timeZone?: string;
	readonly buttonLabel: string;
	readonly dateProvider: () => Date;
}

export function readInsertDateTimeConfig(editor: Editor): ResolvedInsertDateTimeConfig {
	const raw = editor.config.get('insertDateTime');
	const record = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as InsertDateTimeConfig) : {};
	const formats = normalizeFormats(record.formats);
	const configuredDefault =
		typeof record.defaultFormat === 'string' && record.defaultFormat.length > 0 ? record.defaultFormat : undefined;
	const configuredProvider = typeof record.dateProvider === 'function' ? record.dateProvider : Date;

	return {
		enabled: record.enabled !== false,
		formats,
		defaultFormat: configuredDefault ?? formats[0]!.format,
		locale: normalizeLocale(record.locale ?? editor.locale.contentLanguage),
		timeZone: normalizeTimeZone(record.timeZone),
		buttonLabel:
			typeof record.buttonLabel === 'string' && record.buttonLabel.trim()
				? record.buttonLabel.trim()
				: 'Insert date and time',
		dateProvider: () => {
			try {
				return toValidDate(configuredProvider()) ?? new Date(Number.NaN);
			} catch {
				return new Date(Number.NaN);
			}
		},
	};
}

export function normalizeFormats(input: InsertDateTimeConfig['formats']): readonly Required<InsertDateTimeFormat>[] {
	const source = Array.isArray(input) ? input : DEFAULT_INSERT_DATE_TIME_FORMATS;
	const output: Required<InsertDateTimeFormat>[] = [];
	const seen = new Set<string>();

	for (const item of source) {
		const format = typeof item === 'string' ? item : item?.format;
		if (typeof format !== 'string' || format.length === 0 || seen.has(format)) continue;
		const candidateLabel = typeof item === 'string' ? '' : item.label;
		const label = typeof candidateLabel === 'string' && candidateLabel.trim() ? candidateLabel.trim() : format;
		seen.add(format);
		output.push({ format, label });
	}

	if (output.length > 0) return output;
	return DEFAULT_INSERT_DATE_TIME_FORMATS.map(item => ({ ...item }));
}
