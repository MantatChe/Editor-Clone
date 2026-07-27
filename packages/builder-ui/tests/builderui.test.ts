// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';
import {
	createBuilderViewModel,
	renderBuilderSummary,
	renderFeatureTreeHtml,
	selectPreset,
	toggleFeature,
} from '../src/index.js';

describe('P23-S03 builder UI view model', () => {
	test('toggles features through requested state while keeping dependency output visible', () => {
		let model = createBuilderViewModel();
		model = toggleFeature(model, 'image-resize', true);
		expect(model.resolution.requestedFeatureIds).toContain('image-resize');
		expect(model.selected).toEqual(expect.arrayContaining(['image', 'paragraph', 'image-resize']));
		expect(renderBuilderSummary(model)).toContain('Status: valid');
	});

	test('selects presets and renders searchable feature rows', () => {
		const model = selectPreset(createBuilderViewModel(), 'classic');
		expect(model.selected).toContain('table');
		const html = renderFeatureTreeHtml(model);
		expect(html).toContain('data-feature-id="table" checked');
		expect(html).toContain('data-category="Inline"');
	});

	test('surfaces resolver errors to the UI summary', () => {
		const model = createBuilderViewModel({ selected: ['simple-upload', 'base64-upload'] });
		expect(model.resolution.ok).toBe(false);
		expect(renderBuilderSummary(model)).toContain('cannot be enabled together');
	});
});
