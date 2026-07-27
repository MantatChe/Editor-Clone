// SPDX-License-Identifier: MIT

import {
	LOWER_LATIN_LIST_STYLE,
	LOWER_ROMAN_LIST_STYLE,
	UPPER_LATIN_LIST_STYLE,
	UPPER_ROMAN_LIST_STYLE,
} from './constants.js';

export const DEFAULT_LIST_START = 1;
export const MIN_LIST_START = 0;
export const MAX_LIST_START = 9999;

export interface ListPropertiesValue {
	readonly start: number | null;
	readonly reversed: boolean;
}

export function normalizeListStart(value: unknown): number | null {
	if (value === null || value === undefined || value === '') return null;
	if (typeof value === 'number') {
		if (!Number.isSafeInteger(value)) return null;
		return value >= MIN_LIST_START && value <= MAX_LIST_START ? value : null;
	}
	if (typeof value !== 'string') return null;
	const text = value.trim();
	if (!/^\d+$/.test(text)) return null;
	const start = Number(text);
	if (!Number.isSafeInteger(start)) return null;
	return start >= MIN_LIST_START && start <= MAX_LIST_START ? start : null;
}

export function normalizeListStartForStyle(value: unknown, style: unknown): number | null {
	const numeric = normalizeListStart(value);
	if (numeric !== null) return numeric;
	if (typeof value !== 'string') return null;
	const text = value.trim();
	if (!text) return null;

	switch (normalizeNumberedStyle(style)) {
		case LOWER_LATIN_LIST_STYLE:
		case UPPER_LATIN_LIST_STYLE:
			return parseLatinStart(text);
		case LOWER_ROMAN_LIST_STYLE:
		case UPPER_ROMAN_LIST_STYLE:
			return parseRomanStart(text);
		default:
			return null;
	}
}

export function normalizeListReversed(value: unknown): boolean {
	if (value === true) return true;
	if (value === false || value === null || value === undefined) return false;
	if (typeof value === 'string') {
		const normalized = value.trim().toLowerCase();
		return normalized === '' || normalized === 'true' || normalized === 'reversed' || normalized === '1';
	}
	return Boolean(value);
}

function normalizeNumberedStyle(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim().toLowerCase();
	if (normalized === 'lower-alpha') return LOWER_LATIN_LIST_STYLE;
	if (normalized === 'upper-alpha') return UPPER_LATIN_LIST_STYLE;
	if (
		normalized === LOWER_LATIN_LIST_STYLE ||
		normalized === UPPER_LATIN_LIST_STYLE ||
		normalized === LOWER_ROMAN_LIST_STYLE ||
		normalized === UPPER_ROMAN_LIST_STYLE
	) {
		return normalized;
	}
	return null;
}

function parseLatinStart(value: string): number | null {
	if (!/^[a-z]$/i.test(value)) return null;
	const code = value.toUpperCase().charCodeAt(0);
	const start = code - 64;
	return start >= MIN_LIST_START && start <= 26 ? start : null;
}

function parseRomanStart(value: string): number | null {
	const upper = value.toUpperCase();
	if (!/^(?=.)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(upper)) {
		return null;
	}
	let total = 0;
	let previous = 0;
	const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
	for (let index = upper.length - 1; index >= 0; index--) {
		const current = values[upper[index]!] ?? 0;
		total += current < previous ? -current : current;
		previous = Math.max(previous, current);
	}
	return total >= MIN_LIST_START && total <= MAX_LIST_START ? total : null;
}
