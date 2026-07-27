// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	BUILDER_PRESETS,
	createBuilderShellSnapshot,
	renderEditorBuilderShell,
	selectCategory,
	selectFeature,
} from '../src/index.js';

describe('P23 builder UI shell model', () => {
	it('renders a registry-driven category tree with preset resolution', () => {
		const snapshot = createBuilderShellSnapshot({ activePresetId: 'minimal' });

		expect(snapshot.resolution.ok).toBe(true);
		expect(snapshot.categories.map(category => category.category)).toContain('Core');
		expect(snapshot.categories.map(category => category.category)).toContain('AI');
		expect(snapshot.state.selectedFeatureIds).toContain('paragraph');
		expect(snapshot.state.selectedFeatureIds).toContain('utils');
		expect(snapshot.diff.added).toEqual([]);
		expect(snapshot.diff.removed).toEqual([]);
	});

	it('filters by package, toolbar item, docs, and browser-test tags', () => {
		expect(
			createBuilderShellSnapshot({ query: '@editor-clone/paragraph' })
				.categories.flatMap(category => category.visibleFeatures)
				.some(feature => feature.manifest.id === 'paragraph'),
		).toBe(true);
		expect(
			createBuilderShellSnapshot({ query: 'fontBackgroundColor' })
				.categories.flatMap(category => category.visibleFeatures)
				.some(feature => feature.manifest.id === 'color'),
		).toBe(true);
		expect(
			createBuilderShellSnapshot({ query: 'dependency-conflict-resolver' })
				.categories.flatMap(category => category.visibleFeatures)
				.some(feature => feature.manifest.id === 'builder-resolver'),
		).toBe(true);
		expect(
			createBuilderShellSnapshot({ query: 'category:ai' })
				.categories.flatMap(category => category.visibleFeatures)
				.every(feature => feature.manifest.category === 'AI'),
		).toBe(true);
	});

	it('uses the resolver for selection, category bulk actions, and disabled explanations', () => {
		const registry = createBuilderShellSnapshot().categories.flatMap(category =>
			category.features.map(feature => feature.manifest),
		);
		const withImage = selectFeature(registry, ['paragraph'], 'image', true);
		expect(withImage).toContain('image');
		expect(withImage).toContain('widget');

		const inline = selectCategory(registry, ['paragraph'], 'Inline', true);
		expect(inline).toContain('basic-styles');
		expect(inline).toContain('link');

		const files = selectCategory(registry, ['paragraph'], 'Files', true);
		expect(files).toContain('asset-manager');
		expect(
			['upload-adapter-base64', 'upload-adapter-simple', 'upload-adapter-uploadcare-like'].filter(id =>
				files.includes(id),
			),
		).toHaveLength(1);
		expect(createBuilderShellSnapshot({ selectedFeatureIds: files }).resolution.ok).toBe(true);

		const conflictSnapshot = createBuilderShellSnapshot({ selectedFeatureIds: ['upload-adapter-base64'] });
		const uploadSimple = conflictSnapshot.categories
			.flatMap(category => category.features)
			.find(feature => feature.manifest.id === 'upload-adapter-simple');
		expect(uploadSimple?.disabled).toBe(true);
		expect(uploadSimple?.disabledReason).toContain('upload strategy');
	});

	it('ships the full preset set expected by the builder shell', () => {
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
		for (const preset of BUILDER_PRESETS)
			expect(createBuilderShellSnapshot({ activePresetId: preset.id }).resolution.ok).toBe(true);
	});
});

describe('P23 builder UI shell DOM', () => {
	it('renders controls, supports search, and updates preset state', () => {
		const host = document.createElement('div');
		const controller = renderEditorBuilderShell(host, { initialPresetId: 'minimal' });

		expect(host.textContent).toContain('Choose your editor surface');
		expect(host.textContent).toContain('Presets');
		expect(host.textContent).toContain('Tune the package graph');
		expect(host.textContent).toContain('Minimal');
		expect(host.querySelector('[data-editor-builder-preset-id="minimal"]')).not.toBeNull();
		expect(
			host.querySelector(
				'.editor-builder-config-stack > .editor-builder-preset-rail + .editor-builder-main + .editor-builder-sidebar',
			),
		).not.toBeNull();
		expect(host.querySelector('[data-editor-builder-feature-id="paragraph"]')).not.toBeNull();
		expect(host.textContent).toContain('Build analysis');
		expect(host.textContent).toContain('Bundle estimate');
		expect(host.textContent).toContain('Testing coverage tags');
		expect(host.textContent).toContain('Unsupported browser warnings');
		expect(host.textContent).toContain('Build export');
		expect(host.textContent).toContain('builder-config.json');
		controller.setQuery('ai-chat');
		expect(host.textContent).toContain('AI Chat');
		expect(host.textContent).not.toContain('Paragraph block plugin');

		controller.setPreset('ai-assisted');
		expect(controller.getSnapshot().state.activePresetId).toBe('ai-assisted');
		expect(controller.getSnapshot().state.selectedFeatureIds).toContain('ai-chat');
	});

	it('honors shared initial selection and query state', () => {
		const host = document.createElement('div');
		const controller = renderEditorBuilderShell(host, {
			initialPresetId: 'blog',
			initialSelectedFeatureIds: ['paragraph', 'heading'],
			initialQuery: 'heading',
		});

		expect(controller.getSnapshot().state.activePresetId).toBe('blog');
		expect(controller.getSnapshot().state.query).toBe('heading');
		expect(controller.getSnapshot().state.selectedFeatureIds).toEqual([
			'utils',
			'engine',
			'core',
			'ui',
			'paragraph',
			'heading',
		]);
		expect(host.textContent).toContain('Heading');
		expect(host.textContent).not.toContain('Paragraph block plugin');
	});

	it('disables conflicting choices with an actionable explanation', () => {
		const host = document.createElement('div');
		const controller = renderEditorBuilderShell(host);

		controller.setSelectedFeatureIds(['upload-adapter-base64']);
		const disabled = [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].filter(
			input => input.disabled,
		);
		expect(disabled.length).toBeGreaterThan(0);
		expect(host.textContent).toContain('Choose one upload strategy');
		expect(host.textContent).toContain('Build analysis');
		expect(host.textContent).toContain('Known conflicts');
		expect(host.textContent).toContain('Build export');
	});
});
