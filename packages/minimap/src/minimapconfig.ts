// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

/** User-facing configuration for the minimap plugin. */
export interface MinimapConfig {
	/** Which side of the editor to attach the minimap to. */
	readonly position: 'left' | 'right';
	/** Width of the minimap panel in pixels. */
	readonly width: number;
	/** Scale factor applied to document dimensions (0 < scale <= 1). */
	readonly scale: number;
	/** Whether the minimap is enabled on startup. */
	readonly enabled: boolean;
}

const DEFAULT_POSITION = 'right' as const;
const DEFAULT_WIDTH = 120;
const DEFAULT_SCALE = 0.1;
const DEFAULT_ENABLED = true;

/**
 * Read minimap settings from the editor configuration, applying defaults
 * for any missing or invalid values.
 */
export function readMinimapConfig(editor: Editor): MinimapConfig {
	const raw = editor.config.get('minimap') as Partial<MinimapConfig> | undefined;
	return {
		position: raw?.position === 'left' ? 'left' : DEFAULT_POSITION,
		width: clampPositive(raw?.width, DEFAULT_WIDTH),
		scale: clampScale(raw?.scale, DEFAULT_SCALE),
		enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_ENABLED,
	};
}

function clampPositive(value: unknown, fallback: number): number {
	const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
	return Math.max(1, Math.trunc(n));
}

function clampScale(value: unknown, fallback: number): number {
	const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
	return Math.max(0.01, Math.min(1, n));
}
