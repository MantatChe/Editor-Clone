// SPDX-License-Identifier: MIT

import type { BuilderFeatureManifest } from '@editor-clone/builder-manifest';
import type { BuilderResolution } from '@editor-clone/builder-resolver';
import { resolveBuilderConfig } from '@editor-clone/builder-resolver';

export interface BuilderAnalysisReport {
	readonly featureCount: number;
	readonly packageCount: number;
	readonly estimatedSizeKb: number;
	readonly categoryCounts: Readonly<Record<string, number>>;
	readonly licenseSummary: Readonly<Record<string, number>>;
	readonly testTags: readonly string[];
	readonly warnings: readonly string[];
	readonly conflictCount: number;
	readonly unsupportedBrowserWarnings: readonly string[];
}

export interface BuilderAnalysisOptions {
	readonly selected?: readonly string[];
	readonly preset?: string;
	readonly resolution?: BuilderResolution;
}

export function analyzeBuilderConfig(options: BuilderAnalysisOptions): BuilderAnalysisReport {
	const resolution = options.resolution ?? resolveBuilderConfig(options.selected ?? [], { preset: options.preset });
	return analyzeResolvedFeatures(resolution.features, resolution);
}

export function analyzeResolvedFeatures(
	features: readonly BuilderFeatureManifest[],
	resolution?: Pick<BuilderResolution, 'config' | 'conflicts'>,
): BuilderAnalysisReport {
	const categoryCounts: Record<string, number> = {};
	const licenseSummary: Record<string, number> = {};
	const testTags = new Set<string>();
	const warnings: string[] = [];
	const unsupportedBrowserWarnings: string[] = [];
	let estimatedSizeKb = 0;

	for (const feature of features) {
		categoryCounts[feature.category] = (categoryCounts[feature.category] ?? 0) + 1;
		licenseSummary[feature.license] = (licenseSummary[feature.license] ?? 0) + 1;
		estimatedSizeKb += feature.estimatedSizeKb;
		for (const tag of feature.testTags) testTags.add(tag);
		if (feature.flags?.includes('experimental')) warnings.push(`${feature.displayName} is marked experimental.`);
		if (feature.flags?.includes('server'))
			warnings.push(`${feature.displayName} needs a server/export endpoint outside the editor bundle.`);
		if (feature.browserSupport?.evergreen === false)
			unsupportedBrowserWarnings.push(`${feature.displayName}: evergreen browsers not guaranteed.`);
		for (const note of feature.browserSupport?.notes ?? [])
			unsupportedBrowserWarnings.push(`${feature.displayName}: ${note}`);
	}

	return Object.freeze({
		featureCount: features.length,
		packageCount: resolution?.config.packages.length ?? new Set(features.map(feature => feature.packageName)).size,
		estimatedSizeKb,
		categoryCounts: Object.freeze(categoryCounts),
		licenseSummary: Object.freeze(licenseSummary),
		testTags: Object.freeze([...testTags].sort()),
		warnings: Object.freeze(warnings.sort()),
		conflictCount: resolution?.conflicts.length ?? 0,
		unsupportedBrowserWarnings: Object.freeze(unsupportedBrowserWarnings.sort()),
	});
}
