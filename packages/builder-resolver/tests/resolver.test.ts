// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BuilderResolutionError, resolveEditorBuild, resolveEditorBuildConfig } from '../src/index.js';

describe('P23 dependency/conflict resolver', () => {
	it('auto-selects recursive dependencies and emits a stable dependency-first config', () => {
		const resolution = resolveEditorBuild({ selectedFeatureIds: ['admonition'] });

		expect(resolution.ok).toBe(true);
		if (!resolution.ok) throw new Error('expected accepted resolution');
		expect(resolution.config.featureIds).toEqual(['utils', 'engine', 'core', 'ui', 'paragraph', 'admonition']);
		expect(resolution.config.packageNames).toContain('@editor-clone/admonition');
		expect(resolution.config.pluginConstructors).toContain('@editor-clone/admonition:Admonition');
		expect(resolution.config.toolbarItems).toContain('admonition');
		expect(resolution.config.dependencies.admonition).toEqual(['core', 'engine', 'paragraph', 'ui', 'utils']);
		expect(resolution.config.bundleSize.estimatedBytes).toBeGreaterThan(0);
		expect(resolution.decisionTrace.join('\n')).toContain('depends on it');
	});

	it('rejects unresolved manifest conflicts before preview with actionable choices', () => {
		const resolution = resolveEditorBuild({
			selectedFeatureIds: ['upload-adapter-base64', 'upload-adapter-simple'],
		});

		expect(resolution.ok).toBe(false);
		if (resolution.ok) throw new Error('expected rejected resolution');
		expect(resolution.conflicts).toHaveLength(1);
		expect(resolution.conflicts[0]?.choices).toEqual([
			expect.objectContaining({
				keepFeatureId: 'upload-adapter-base64',
				removeFeatureId: 'upload-adapter-simple',
			}),
			expect.objectContaining({
				keepFeatureId: 'upload-adapter-simple',
				removeFeatureId: 'upload-adapter-base64',
			}),
		]);
		expect(resolution.diagnostics.some(item => item.code === 'unresolved-conflict')).toBe(true);
		expect(resolution.decisionTrace.at(-1)).toBe('Configuration rejected before preview.');
	});

	it('applies explicit conflict preferences and removes the losing feature', () => {
		const resolution = resolveEditorBuild({
			selectedFeatureIds: ['upload-adapter-base64', 'upload-adapter-simple'],
			conflictPreferences: [
				{
					keepFeatureId: 'upload-adapter-simple',
					removeFeatureId: 'upload-adapter-base64',
					note: 'remote uploads only',
				},
			],
		});

		expect(resolution.ok).toBe(true);
		if (!resolution.ok) throw new Error('expected accepted resolution');
		expect(resolution.config.featureIds).toContain('upload-adapter-simple');
		expect(resolution.config.featureIds).not.toContain('upload-adapter-base64');
		expect(resolution.conflicts).toEqual([]);
		expect(resolution.decisionTrace.join('\n')).toContain('remote uploads only');
	});

	it('rejects excluded dependencies instead of falling back to a happy-path preview', () => {
		const resolution = resolveEditorBuild({
			selectedFeatureIds: ['admonition'],
			excludedFeatureIds: ['paragraph'],
		});

		expect(resolution.ok).toBe(false);
		if (resolution.ok) throw new Error('expected rejected resolution');
		expect(resolution.diagnostics.some(item => item.code === 'dependency-excluded')).toBe(true);
		expect(() =>
			resolveEditorBuildConfig({ selectedFeatureIds: ['admonition'], excludedFeatureIds: ['paragraph'] }),
		).toThrow(BuilderResolutionError);
	});

	it('keeps diagnostics deterministic for unknown features and duplicate selections', () => {
		const resolution = resolveEditorBuild({ selectedFeatureIds: ['paragraph', 'paragraph', 'missing-feature'] });

		expect(resolution.ok).toBe(false);
		expect(resolution.diagnostics.map(item => item.code)).toEqual(['duplicate-selection', 'unknown-feature']);
	});
});
