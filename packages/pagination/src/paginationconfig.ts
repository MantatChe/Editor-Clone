// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_MARGIN, DEFAULT_PAGE_HEIGHT, DEFAULT_PAGE_WIDTH } from './constants.js';

export interface PaginationPageSettings {
	readonly pageWidth: number;
	readonly pageHeight: number;
	readonly marginTop: number;
	readonly marginBottom: number;
	readonly marginLeft: number;
	readonly marginRight: number;
}

export function readPaginationSettings(editor: Editor): PaginationPageSettings {
	const raw = editor.config.get('pagination') as Partial<PaginationPageSettings> | undefined;
	return {
		pageWidth: clampPositive(raw?.pageWidth, DEFAULT_PAGE_WIDTH),
		pageHeight: clampPositive(raw?.pageHeight, DEFAULT_PAGE_HEIGHT),
		marginTop: clampNonNegative(raw?.marginTop, DEFAULT_MARGIN),
		marginBottom: clampNonNegative(raw?.marginBottom, DEFAULT_MARGIN),
		marginLeft: clampNonNegative(raw?.marginLeft, DEFAULT_MARGIN),
		marginRight: clampNonNegative(raw?.marginRight, DEFAULT_MARGIN),
	};
}

function clampPositive(value: unknown, fallback: number): number {
	const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
	return Math.max(1, Math.trunc(n));
}

function clampNonNegative(value: unknown, fallback: number): number {
	const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
	return Math.max(0, Math.trunc(n));
}
