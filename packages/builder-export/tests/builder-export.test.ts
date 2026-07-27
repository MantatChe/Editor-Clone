// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { resolveEditorBuild } from '@editor-clone/builder-resolver';
import { createBuilderExportBundle, createBuilderExportSummaryMarkdown } from '../src/index.js';

describe('P23 builder export artifacts', () => {
	it('emits deterministic manifest, custom editor module, package metadata, and README', () => {
		const resolution = resolveEditorBuild({
			selectedFeatureIds: ['paragraph', 'heading', 'basic-styles', 'link'],
		});
		expect(resolution.ok).toBe(true);
		const first = createBuilderExportBundle({
			resolution,
			includeDecisionTrace: true,
			presetId: 'technical-writing',
			query: 'math',
		});
		const second = createBuilderExportBundle({
			resolution,
			includeDecisionTrace: true,
			presetId: 'technical-writing',
			query: 'math',
		});

		expect(first.ok).toBe(true);
		expect(first.contentHash).toBe(second.contentHash);
		expect(first.artifacts.map(item => item.filename)).toEqual([
			'builder-config.json',
			'src/custom-editor.ts',
			'package.json',
			'README.md',
		]);
		expect(first.artifacts.every(item => item.bytes > 0 && item.contentHash.startsWith('fnv1a-'))).toBe(true);

		const module = first.artifacts.find(item => item.filename === 'src/custom-editor.ts')?.content ?? '';
		expect(module).toContain(
			"import { ClassicEditor, type ClassicEditorConfig } from '@editor-clone/classic-editor';",
		);
		expect(module).toContain("from '@editor-clone/paragraph'");
		expect(module).toContain('export function createCustomEditor');
		expect(module).toContain('CustomEditorToolbarItems');

		const pkg = JSON.parse(first.artifacts.find(item => item.filename === 'package.json')!.content) as {
			dependencies: Record<string, string>;
		};
		expect(pkg.dependencies['@editor-clone/classic-editor']).toBe('workspace:*');
		expect(pkg.dependencies['@editor-clone/paragraph']).toBe('workspace:*');

		const manifest = JSON.parse(first.artifacts.find(item => item.filename === 'builder-config.json')!.content) as {
			featureIds: string[];
			presetId: string;
			query: string;
			decisionTrace: string[];
		};
		expect(manifest.featureIds).toContain('paragraph');
		expect(manifest.presetId).toBe('technical-writing');
		expect(manifest.query).toBe('math');
		expect(manifest.decisionTrace.at(-1)).toBe('Configuration accepted for preview.');
	});

	it('returns a blocked bundle instead of generating happy-path artifacts for rejected selections', () => {
		const resolution = resolveEditorBuild({
			selectedFeatureIds: ['upload-adapter-base64', 'upload-adapter-simple'],
		});
		expect(resolution.ok).toBe(false);
		const bundle = createBuilderExportBundle({ resolution });

		expect(bundle.ok).toBe(false);
		expect(bundle.artifacts).toEqual([]);
		expect(bundle.blockedReason).toContain('Cannot preview with both');
		expect(createBuilderExportSummaryMarkdown(bundle)).toContain('Builder export blocked');
	});

	it('sanitizes custom names without losing the accepted resolution', () => {
		const resolution = resolveEditorBuild({ selectedFeatureIds: ['paragraph'] });
		const bundle = createBuilderExportBundle({
			resolution,
			packageName: 'Bad Package Name!',
			editorClassName: '123 editor',
		});

		expect(bundle.packageName).toBe('@editor-clone/custom-editor-build');
		expect(bundle.editorClassName).toBe('_123_editor');
		expect(bundle.selectedFeatureIds).toContain('paragraph');
	});
});
