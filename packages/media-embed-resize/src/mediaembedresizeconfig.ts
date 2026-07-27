// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

export interface MediaEmbedResizeConfig {
	readonly unit: 'px' | '%';
	readonly stepPx: number;
	readonly stepPercent: number;
	readonly minWidthPx: number;
	readonly minWidthPercent: number;
}

const DEFAULT_CONFIG: MediaEmbedResizeConfig = {
	unit: 'px',
	stepPx: 10,
	stepPercent: 2,
	minWidthPx: 160,
	minWidthPercent: 10,
};

export function readMediaEmbedResizeConfig(editor: Editor): MediaEmbedResizeConfig {
	const raw = editor.config.get('mediaEmbed.resize') as Partial<MediaEmbedResizeConfig> | undefined;
	return {
		unit: raw?.unit === '%' ? '%' : 'px',
		stepPx: positiveNumber(raw?.stepPx, DEFAULT_CONFIG.stepPx),
		stepPercent: positiveNumber(raw?.stepPercent, DEFAULT_CONFIG.stepPercent),
		minWidthPx: positiveNumber(raw?.minWidthPx, DEFAULT_CONFIG.minWidthPx),
		minWidthPercent: positiveNumber(raw?.minWidthPercent, DEFAULT_CONFIG.minWidthPercent),
	};
}

function positiveNumber(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}
