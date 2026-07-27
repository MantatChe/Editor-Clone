// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, test } from 'vitest';
import { encodeEditorBuilderShareState } from '../src/presets/share-state.js';
import { initEditorBuilder } from '../src/main.js';

describe('editor-builder app shell', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		window.history.replaceState(null, '', '/');
	});

	test('renders a valid minimal build, live preview column, and share URL', () => {
		const { controller, root } = mountBuilder();
		const snapshot = controller.shell.getSnapshot();

		expect(root.textContent).toContain('Choose your editor surface');
		expect(root.textContent).toContain('Configuration accepted before preview.');
		expect(snapshot.state.activePresetId).toBe('minimal');
		expect(snapshot.resolution.ok).toBe(true);
		expect(snapshot.state.selectedFeatureIds).toContain('paragraph');
		expect(snapshot.state.selectedFeatureIds).toContain('basic-styles');
		expect(root.querySelector('.editor-builder-app__preview')).not.toBeNull();
		expect(shareUrl(root).value).toContain('state=');
		expect(root.getAttribute('data-editor-builder-share-state')).toBeTruthy();
	});

	test('applies presets and updates feature tree, analysis, export, and share URL together', () => {
		const { controller, root } = mountBuilder();

		controller.shell.setPreset('technical-writing');
		const snapshot = controller.shell.getSnapshot();

		expect(snapshot.state.activePresetId).toBe('technical-writing');
		expect(snapshot.state.selectedFeatureIds).toContain('math');
		expect(snapshot.state.selectedFeatureIds).toContain('diagram');
		expect(snapshot.state.selectedFeatureIds).toContain('code-block');
		expect(configExport(root)?.value).toContain('math');
		expect(configExport(root)?.value).toContain('technical-writing');
		expect(root.textContent).toMatch(/Build analysis/u);
		expect(shareUrl(root).value).toContain('state=');
	});

	test('restores rejected shared state instead of silently producing a valid build', () => {
		const state = encodeEditorBuilderShareState({
			featureIds: ['upload-adapter-base64', 'upload-adapter-simple'],
			presetId: 'minimal',
			schemaVersion: 1,
		});
		const { controller, root } = mountBuilder(`/?state=${state}`);
		const snapshot = controller.shell.getSnapshot();

		expect(snapshot.resolution.ok).toBe(false);
		expect(snapshot.state.selectedFeatureIds).toEqual(
			expect.arrayContaining(['upload-adapter-base64', 'upload-adapter-simple']),
		);
		expect(root.textContent).toContain('Configuration rejected before preview.');
		expect(root.textContent).toContain('Cannot preview with both');
		expect(root.textContent).toContain('Blocked by resolver');
		expect(configExport(root)).toBeNull();
	});

	test('filters feature rows without mutating the selected configuration', () => {
		const { controller, root } = mountBuilder();

		controller.shell.setQuery('table');
		const snapshot = controller.shell.getSnapshot();

		expect(snapshot.state.query).toBe('table');
		expect(snapshot.state.selectedFeatureIds).toContain('paragraph');
		expect(
			snapshot.categories
				.flatMap(category => category.visibleFeatures)
				.some(item => item.manifest.id === 'table'),
		).toBe(true);
		expect(
			snapshot.categories
				.flatMap(category => category.visibleFeatures)
				.some(item => item.manifest.id === 'base64-upload'),
		).toBe(false);
		expect(root.textContent).toContain('Configuration accepted before preview.');
		expect(shareUrl(root).value).toContain('state=');
	});
});

function mountBuilder(path = '/builder'): {
	readonly controller: ReturnType<typeof initEditorBuilder>;
	readonly root: HTMLElement;
} {
	window.history.replaceState(null, '', new URL(path, window.location.origin).toString());
	document.body.innerHTML = '<div id="editor-builder-root"></div>';
	const root = required<HTMLElement>(document, '#editor-builder-root');
	const controller = initEditorBuilder(root);

	return { controller, root };
}

function shareUrl(root: ParentNode): HTMLInputElement {
	return required(root, '[data-testid="builder-share-url"]');
}

function configExport(root: ParentNode): HTMLTextAreaElement | null {
	return root.querySelector('textarea[aria-label="builder-config.json generated content"]');
}

function required<T extends Element>(root: ParentNode, selector: string): T {
	const element = root.querySelector<T>(selector);
	if (!element) throw new Error(`test:missing-element:${selector}`);
	return element;
}
