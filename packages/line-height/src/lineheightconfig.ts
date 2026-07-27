// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_LINE_HEIGHT_VALUE } from './constants.js';

export interface LineHeightOption {
	readonly value: string;
	readonly label: string;
}

export const DEFAULT_LINE_HEIGHT_OPTIONS: readonly LineHeightOption[] = Object.freeze([
	{ value: DEFAULT_LINE_HEIGHT_VALUE, label: 'Default' },
	{ value: '1', label: '1' },
	{ value: '1.15', label: '1.15' },
	{ value: '1.5', label: '1.5' },
	{ value: '2', label: '2' },
]);

const LINE_HEIGHT_VALUE_RE = /^(?:normal|(?:[0-9]+(?:\.[0-9]+)?)(?:%|px|em|rem)?)$/i;

export function readLineHeightOptions(editor: Editor): LineHeightOption[] {
	const raw = editor.config.get('lineHeight.options');
	const source = Array.isArray(raw) ? raw : DEFAULT_LINE_HEIGHT_OPTIONS;
	const out: LineHeightOption[] = [];
	const seen = new Set<string>();

	for (const item of source) {
		const option = normalizeLineHeightOption(item);
		if (!option || seen.has(option.value)) continue;
		seen.add(option.value);
		out.push(option);
	}

	if (!seen.has(DEFAULT_LINE_HEIGHT_VALUE)) {
		out.unshift({ value: DEFAULT_LINE_HEIGHT_VALUE, label: 'Default' });
	}

	return out;
}

export function normalizeLineHeightCommandValue(value: unknown, options: readonly LineHeightOption[]): string {
	const normalized = normalizeLineHeightValue(value);
	if (normalized === DEFAULT_LINE_HEIGHT_VALUE) return DEFAULT_LINE_HEIGHT_VALUE;
	return options.some(option => option.value === normalized) ? normalized : DEFAULT_LINE_HEIGHT_VALUE;
}

export function normalizeLineHeightValue(value: unknown): string {
	if (typeof value !== 'string' && typeof value !== 'number') return DEFAULT_LINE_HEIGHT_VALUE;
	const normalized = String(value).trim().toLowerCase();
	if (!normalized || normalized === DEFAULT_LINE_HEIGHT_VALUE) return DEFAULT_LINE_HEIGHT_VALUE;
	return isSafeLineHeightValue(normalized) ? normalized : DEFAULT_LINE_HEIGHT_VALUE;
}

export function normalizeLineHeightStyleValue(value: unknown): string | null {
	if (typeof value !== 'string' && typeof value !== 'number') return null;
	const normalized = String(value).trim().toLowerCase();
	if (!normalized || normalized === DEFAULT_LINE_HEIGHT_VALUE) return null;
	return isSafeLineHeightValue(normalized) ? normalized : null;
}

export function isDefaultLineHeightValue(value: unknown): boolean {
	return normalizeLineHeightValue(value) === DEFAULT_LINE_HEIGHT_VALUE;
}

function normalizeLineHeightOption(raw: unknown): LineHeightOption | null {
	if (typeof raw === 'string' || typeof raw === 'number') {
		const value = normalizeLineHeightValue(raw);
		return { value, label: labelForLineHeight(value) };
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const value = normalizeLineHeightValue(record.value);
	const label =
		typeof record.label === 'string' && record.label.trim()
			? record.label.trim()
			: typeof record.title === 'string' && record.title.trim()
				? record.title.trim()
				: labelForLineHeight(value);
	return { value, label };
}

function labelForLineHeight(value: string): string {
	return value === DEFAULT_LINE_HEIGHT_VALUE ? 'Default' : value;
}

function isSafeLineHeightValue(value: string): boolean {
	if (!LINE_HEIGHT_VALUE_RE.test(value)) return false;
	const numeric = Number.parseFloat(value);
	if (!Number.isFinite(numeric)) return value === 'normal';
	return numeric > 0 && numeric <= 10;
}
