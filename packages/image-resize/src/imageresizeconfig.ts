// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

export interface ImageResizeConfig {
	readonly unit: 'px' | '%';
	readonly stepPx: number;
	readonly stepPercent: number;
	readonly minWidthPx: number;
	readonly minWidthPercent: number;
	readonly defaultInsertedWidth: string | null;
	/** Prevents interactive and command-driven widths from exceeding the visible container. */
	readonly restrictToContainer: boolean;
	/** Optional absolute ceiling applied together with the measured container ceiling. */
	readonly maxWidthPx: number | null;
}

const DEFAULT_CONFIG: ImageResizeConfig = {
	unit: 'px',
	stepPx: 5,
	stepPercent: 1,
	minWidthPx: 20,
	minWidthPercent: 2,
	defaultInsertedWidth: '50%',
	restrictToContainer: false,
	maxWidthPx: null,
};

export function readImageResizeConfig(editor: Editor): ImageResizeConfig {
	const raw = editor.config.get('image.resize') as Partial<ImageResizeConfig> | undefined;
	return {
		unit: raw?.unit === '%' ? '%' : 'px',
		stepPx: positiveNumber(raw?.stepPx, DEFAULT_CONFIG.stepPx),
		stepPercent: positiveNumber(raw?.stepPercent, DEFAULT_CONFIG.stepPercent),
		minWidthPx: positiveNumber(raw?.minWidthPx, DEFAULT_CONFIG.minWidthPx),
		minWidthPercent: positiveNumber(raw?.minWidthPercent, DEFAULT_CONFIG.minWidthPercent),
		defaultInsertedWidth: normalizeDefaultInsertedWidth(raw?.defaultInsertedWidth),
		restrictToContainer: raw?.restrictToContainer === true,
		maxWidthPx: optionalPositiveNumber(raw?.maxWidthPx),
	};
}

function positiveNumber(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function optionalPositiveNumber(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function normalizeDefaultInsertedWidth(value: unknown): string | null {
	if (value === false || value === null) return null;
	if (typeof value !== 'string') return DEFAULT_CONFIG.defaultInsertedWidth;
	const trimmed = value.trim();
	return /^(?:\d+(?:\.\d+)?(?:px|%)|auto)$/i.test(trimmed) ? trimmed : DEFAULT_CONFIG.defaultInsertedWidth;
}
