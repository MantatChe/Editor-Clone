// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';
import { resolveBuilderConfig } from '../src/index.js';

describe('P23-S02 builder resolver', () => {
	test('auto-selects transitive dependencies and produces stable editor config', () => {
		const result = resolveBuilderConfig(['image-resize', 'bookmark']);
		expect(result.ok).toBe(true);
		expect(result.selectedFeatureIds).toEqual(
			expect.arrayContaining(['paragraph', 'typing', 'undo', 'image', 'image-resize', 'link', 'bookmark']),
		);
		expect(result.autoSelectedFeatureIds).toEqual(expect.arrayContaining(['image', 'link', 'paragraph']));
		expect(result.config.toolbar).toEqual(
			expect.arrayContaining(['insertImage', 'resizeImage', 'link', 'bookmark']),
		);
		expect(result.config.packages).toContain('@editor-clone/image-resize');
	});

	test('expands preset aliases and nested preset ids', () => {
		const result = resolveBuilderConfig([], { preset: 'technical-writing' });
		expect(result.ok).toBe(true);
		expect(result.selectedFeatureIds).toEqual(
			expect.arrayContaining(['code-block', 'math', 'diagram', 'details', 'admonition', 'comments']),
		);
		expect(result.trace.some(line => line.includes('expand preset alias docs'))).toBe(true);
	});

	test('rejects impossible upload adapter combinations before preview', () => {
		const result = resolveBuilderConfig(['simple-upload', 'base64-upload']);
		expect(result.ok).toBe(false);
		expect(result.conflicts).toHaveLength(1);
		expect(result.conflicts[0]?.featureId).toBe('base64-upload');
		expect(result.conflicts[0]?.conflictsWith).toBe('simple-upload');
	});

	test('keeps unknown features explicit instead of silently dropping them', () => {
		const result = resolveBuilderConfig(['not-a-feature']);
		expect(result.ok).toBe(false);
		expect(result.unknownFeatures).toEqual([{ featureId: 'not-a-feature', source: 'selected' }]);
	});
});
