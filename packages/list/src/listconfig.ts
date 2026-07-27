// SPDX-License-Identifier: MIT

import { BULLETED_LIST, DEFAULT_LIST_INDENT, MAX_LIST_INDENT, NUMBERED_LIST } from './constants.js';

export type ListType = typeof BULLETED_LIST | typeof NUMBERED_LIST;

export function normalizeListType(value: unknown): ListType {
	return value === NUMBERED_LIST ? NUMBERED_LIST : BULLETED_LIST;
}

export function listTypeToViewName(type: ListType): 'ul' | 'ol' {
	return type === NUMBERED_LIST ? 'ol' : 'ul';
}

export function viewNameToListType(viewName: string): ListType | null {
	if (viewName === 'ol') return NUMBERED_LIST;
	if (viewName === 'ul') return BULLETED_LIST;
	return null;
}

export function normalizeListIndent(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_LIST_INDENT;
	return Math.max(0, Math.min(MAX_LIST_INDENT, Math.trunc(value)));
}
