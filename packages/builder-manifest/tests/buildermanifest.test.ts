// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';
import {
	BUILDER_CATEGORIES,
	BUILDER_PRESETS,
	DEFAULT_BUILDER_FEATURES,
	createFeatureRegistry,
	decodeBuilderState,
	encodeBuilderState,
} from '../src/index.js';

describe('P23-S01 builder manifest registry', () => {
	test('has unique feature ids across all visible categories', () => {
		const ids = new Set(DEFAULT_BUILDER_FEATURES.map(feature => feature.id));
		expect(ids.size).toBe(DEFAULT_BUILDER_FEATURES.length);
		expect(
			BUILDER_CATEGORIES.every(category =>
				DEFAULT_BUILDER_FEATURES.some(feature => feature.category === category),
			),
		).toBe(true);
	});

	test('covers required builder presets and package metadata', () => {
		const registry = createFeatureRegistry();
		expect(BUILDER_PRESETS.map(preset => preset.id)).toEqual([
			'minimal',
			'classic',
			'blog',
			'email',
			'docs',
			'technical-writing',
			'collaboration',
			'media-heavy',
			'full-featured',
			'ai-assisted',
		]);
		expect(registry.get('table')?.toolbarItems).toContain('mergeTableCells');
		expect(registry.get('react-adapter')?.dependencies).toContain('headless-editor');
		expect(registry.get('runtime-diagnostics')?.packageName).toBe('@editor-clone/diagnostics');
	});

	test('encodes share state without losing selected features', () => {
		const encoded = encodeBuilderState({ preset: 'classic', selected: ['bold', 'table', 'link'] });
		expect(decodeBuilderState(encoded)).toEqual({ preset: 'classic', selected: ['bold', 'link', 'table'] });
	});
});
