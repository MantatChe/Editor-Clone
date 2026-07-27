// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Minimap, readMinimapConfig } from '../src/index.js';

function editorWithConfig(value: unknown) {
	return { config: { get: (key: string) => (key === 'minimap' ? value : undefined) } } as Parameters<typeof readMinimapConfig>[0];
}

describe('Minimap', () => {
	it('exports the aggregate plugin', () => {
		expect(Minimap.pluginName).toBe('Minimap');
	});

	it('normalizes missing and invalid config to safe defaults', () => {
		expect(readMinimapConfig(editorWithConfig(undefined))).toEqual({
			position: 'right',
			width: 120,
			scale: 0.1,
			enabled: true,
		});
		expect(readMinimapConfig(editorWithConfig({ position: 'top', width: -3, scale: 2, enabled: false }))).toEqual({
			position: 'right',
			width: 1,
			scale: 1,
			enabled: false,
		});
	});

	it('accepts explicit left-side compact config', () => {
		expect(readMinimapConfig(editorWithConfig({ position: 'left', width: 80.9, scale: 0.05 }))).toEqual({
			position: 'left',
			width: 80,
			scale: 0.05,
			enabled: true,
		});
	});
});
