// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { resolveEditorBuild } from '@editor-clone/builder-resolver';
import {
	createBuilderAnalysisJson,
	createBuilderAnalysisReport,
	createBuilderAnalysisSummaryMarkdown,
} from '../src/index.js';

describe('P23 build analysis reports', () => {
	it('summarizes accepted selections with deterministic bundle, license, dependency, and test coverage data', () => {
		const resolution = resolveEditorBuild({ selectedFeatureIds: ['paragraph', 'heading', 'basic-styles', 'link'] });
		expect(resolution.ok).toBe(true);
		const first = createBuilderAnalysisReport({ resolution });
		const second = createBuilderAnalysisReport({ resolution });

		expect(first.ok).toBe(true);
		expect(first.status).toBe('ready');
		expect(first.contentHash).toBe(second.contentHash);
		expect(first.featureCount).toBe(first.selectedFeatureIds.length);
		expect(first.packageCount).toBeGreaterThan(0);
		expect(first.bundleSize.estimatedBytes).toBeGreaterThan(0);
		expect(first.bundleSize.items.some(item => item.featureId === 'paragraph')).toBe(true);
		expect(first.licenses.groups.some(group => group.license === 'MIT')).toBe(true);
		expect(first.dependencies.featureDependencyEdges.some(edge => edge.featureId === 'paragraph')).toBe(true);
		expect(first.testing.browserTestTags).toContain('phase-0');
		expect(first.testing.categoryTags.some(tag => tag.startsWith('category:'))).toBe(true);
		expect(first.categoryBreakdown.some(item => item.category === 'Blocks')).toBe(true);
		expect(createBuilderAnalysisJson(first)).toContain('"bundleSize"');
		expect(createBuilderAnalysisSummaryMarkdown(first)).toContain('Builder analysis: ready');
	});

	it('keeps rejected selections blocked instead of analyzing a happy-path replacement', () => {
		const resolution = resolveEditorBuild({
			selectedFeatureIds: ['upload-adapter-base64', 'upload-adapter-simple'],
		});
		expect(resolution.ok).toBe(false);
		const report = createBuilderAnalysisReport({
			resolution,
			selectedFeatureIds: ['upload-adapter-base64', 'upload-adapter-simple'],
		});

		expect(report.ok).toBe(false);
		expect(report.status).toBe('blocked');
		expect(report.selectedFeatureIds).toEqual(['upload-adapter-base64', 'upload-adapter-simple']);
		expect(report.conflicts.unresolved).toHaveLength(1);
		expect(report.conflicts.declaredForSelection).toHaveLength(1);
		expect(report.warnings.some(warning => warning.code === 'resolver:blocked')).toBe(true);
		expect(report.decisionTrace.at(-1)).toBe('Configuration rejected before preview.');
	});

	it('flags unsupported browser targets and legacy-sensitive feature combinations', () => {
		const resolution = resolveEditorBuild({ selectedFeatureIds: ['media-embed', 'upload-adapter-simple'] });
		expect(resolution.ok).toBe(true);
		const report = createBuilderAnalysisReport({ resolution, targetBrowsers: ['chromium', 'ie11'] });

		expect(report.targetBrowsers).toEqual(['chromium', 'ie11']);
		expect(report.unsupportedBrowserWarnings.map(warning => warning.code)).toContain('browser:unsupported-target');
		expect(report.unsupportedBrowserWarnings.map(warning => warning.code)).toContain(
			'browser:legacy-sensitive-features',
		);
	});
});
