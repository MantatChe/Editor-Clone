// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { BULLETED_LIST, NUMBERED_LIST, type ListType } from '@editor-clone/list';
import {
	CIRCLE_LIST_STYLE,
	DECIMAL_LIST_STYLE,
	DEFAULT_LIST_STYLE_VALUE,
	DISC_LIST_STYLE,
	LOWER_LATIN_LIST_STYLE,
	LOWER_ROMAN_LIST_STYLE,
	NONE_LIST_STYLE,
	SQUARE_LIST_STYLE,
	UPPER_LATIN_LIST_STYLE,
	UPPER_ROMAN_LIST_STYLE,
} from './constants.js';
import { GREEK_NUMERIC_LIST_STYLE } from './greeknumeric.js';

export type ListStyleValue = string;

export interface ListStyleOption {
	readonly value: typeof DEFAULT_LIST_STYLE_VALUE | ListStyleValue;
	readonly label: string;
	readonly group?: 'bulleted' | 'numbered';
}

export const BULLETED_LIST_STYLES: readonly ListStyleValue[] = Object.freeze([
	DISC_LIST_STYLE,
	CIRCLE_LIST_STYLE,
	SQUARE_LIST_STYLE,
	NONE_LIST_STYLE,
]);

export const NUMBERED_LIST_STYLES: readonly ListStyleValue[] = Object.freeze([
	DECIMAL_LIST_STYLE,
	LOWER_ROMAN_LIST_STYLE,
	UPPER_ROMAN_LIST_STYLE,
	LOWER_LATIN_LIST_STYLE,
	UPPER_LATIN_LIST_STYLE,
	GREEK_NUMERIC_LIST_STYLE,
]);

const LIST_STYLE_SET = new Set<ListStyleValue>([...BULLETED_LIST_STYLES, ...NUMBERED_LIST_STYLES]);

export const DEFAULT_LIST_STYLE_OPTIONS: readonly ListStyleOption[] = Object.freeze([
	{ value: DEFAULT_LIST_STYLE_VALUE, label: 'Default' },
	{ value: DISC_LIST_STYLE, label: 'Disc', group: 'bulleted' },
	{ value: CIRCLE_LIST_STYLE, label: 'Circle', group: 'bulleted' },
	{ value: SQUARE_LIST_STYLE, label: 'Square', group: 'bulleted' },
	{ value: NONE_LIST_STYLE, label: 'None', group: 'bulleted' },
	{ value: DECIMAL_LIST_STYLE, label: 'Decimal', group: 'numbered' },
	{ value: LOWER_ROMAN_LIST_STYLE, label: 'Lower Roman', group: 'numbered' },
	{ value: UPPER_ROMAN_LIST_STYLE, label: 'Upper Roman', group: 'numbered' },
	{ value: LOWER_LATIN_LIST_STYLE, label: 'Lower Latin', group: 'numbered' },
	{ value: UPPER_LATIN_LIST_STYLE, label: 'Upper Latin', group: 'numbered' },
	{ value: GREEK_NUMERIC_LIST_STYLE, label: 'Greek numeric', group: 'numbered' },
]);

export function readListStyleOptions(editor: Editor): ListStyleOption[] {
	const raw = readConfiguredListStyleOptions(editor);
	const source = expandConfiguredListStyleSource(raw);
	const out: ListStyleOption[] = [];
	const seen = new Set<string>();

	for (const item of source) {
		const option = normalizeListStyleOption(item);
		if (!option || seen.has(option.value)) continue;
		seen.add(option.value);
		out.push(option);
	}

	if (!seen.has(DEFAULT_LIST_STYLE_VALUE)) {
		out.unshift({ value: DEFAULT_LIST_STYLE_VALUE, label: 'Default' });
	}
	return out;
}

function readConfiguredListStyleOptions(editor: Editor): unknown {
	const direct = editor.config.get('listProperties.styles');
	if (direct !== undefined) return direct;
	return editor.config.get('list.properties.styles');
}

function expandConfiguredListStyleSource(raw: unknown): readonly unknown[] {
	if (raw === false) return [DEFAULT_LIST_STYLE_VALUE];
	if (Array.isArray(raw)) return raw;
	if (raw && typeof raw === 'object') {
		const record = raw as Record<string, unknown>;
		const source: unknown[] = [DEFAULT_LIST_STYLE_VALUE];
		appendGroupedListStyleSource(source, record.bulleted, 'bulleted');
		appendGroupedListStyleSource(source, record.numbered, 'numbered');
		return source.length > 1 ? source : DEFAULT_LIST_STYLE_OPTIONS;
	}
	return DEFAULT_LIST_STYLE_OPTIONS;
}

function appendGroupedListStyleSource(
	source: unknown[],
	groupSource: unknown,
	group: 'bulleted' | 'numbered',
): void {
	if (groupSource === false) return;
	if (!Array.isArray(groupSource)) return;
	for (const value of groupSource) {
		if (value && typeof value === 'object' && !Array.isArray(value)) {
			source.push({ ...value, group });
		} else {
			source.push({ value, group });
		}
	}
}

export function normalizeListStyle(value: unknown): ListStyleValue | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim().toLowerCase();
	if (normalized === 'lower-alpha') return LOWER_LATIN_LIST_STYLE;
	if (normalized === 'upper-alpha') return UPPER_LATIN_LIST_STYLE;
	if (LIST_STYLE_SET.has(normalized as ListStyleValue)) return normalized as ListStyleValue;
	return isSafeCustomListStyleName(normalized) ? normalized : null;
}

function normalizeListStyleOption(raw: unknown): ListStyleOption | null {
	if (typeof raw === 'string') {
		if (raw === DEFAULT_LIST_STYLE_VALUE) return { value: DEFAULT_LIST_STYLE_VALUE, label: 'Default' };
		const value = normalizeListStyle(raw);
		return value ? { value, label: labelForListStyle(value), group: groupForListStyle(value) } : null;
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const value =
		record.value === DEFAULT_LIST_STYLE_VALUE ? DEFAULT_LIST_STYLE_VALUE : normalizeListStyle(record.value);
	if (!value) return null;
	return {
		value,
		label:
			typeof record.label === 'string' && record.label.trim()
				? record.label.trim()
				: value === DEFAULT_LIST_STYLE_VALUE
					? 'Default'
					: labelForListStyle(value),
		group:
			record.group === 'bulleted' || record.group === 'numbered'
				? record.group
				: value === DEFAULT_LIST_STYLE_VALUE
					? undefined
					: groupForListStyle(value),
	};
}

function labelForListStyle(value: ListStyleValue): string {
	const option = DEFAULT_LIST_STYLE_OPTIONS.find(item => item.value === value);
	return option?.label ?? value;
}

export function isListStyleCompatibleWithType(style: ListStyleValue, type: ListType): boolean {
	if (BULLETED_LIST_STYLES.includes(style)) return type === BULLETED_LIST;
	if (NUMBERED_LIST_STYLES.includes(style)) return type === NUMBERED_LIST;
	return true;
}

function groupForListStyle(value: ListStyleValue): 'bulleted' | 'numbered' {
	return BULLETED_LIST_STYLES.includes(value) ? 'bulleted' : 'numbered';
}

function isSafeCustomListStyleName(value: string): boolean {
	return /^(?:[a-z][a-z0-9-]*|--[a-z0-9-]+)$/.test(value);
}
