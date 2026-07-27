// SPDX-License-Identifier: MIT

import { describe, expect, test } from 'vitest';
import { analyzeBuilderConfig } from '../src/index.js';
import { resolveBuilderConfig } from '@editor-clone/builder-resolver';

describe('P23-S06 builder analysis', () => {
	test('summarizes bundle size, licenses, categories and coverage tags', () => {
		const report = analyzeBuilderConfig({ selected: ['table', 'image-resize', 'comments'] });
		expect(report.featureCount).toBeGreaterThan(6);
		expect(report.estimatedSizeKb).toBeGreaterThan(40);
		expect(report.licenseSummary.MIT).toBe(report.featureCount);
		expect(report.categoryCounts.Tables).toBe(1);
		expect(report.testTags).toEqual(expect.arrayContaining(['p5', 'p6', 'p11']));
	});

	test('surfaces conflicts and experimental/server warnings', () => {
		const resolution = resolveBuilderConfig(['simple-upload', 'base64-upload', 'export-pdf', 'math']);
		const report = analyzeBuilderConfig({ resolution });
		expect(report.conflictCount).toBe(1);
		expect(report.warnings.some(warning => warning.includes('Export PDF'))).toBe(true);
		expect(report.warnings.some(warning => warning.includes('Math'))).toBe(true);
	});
});
