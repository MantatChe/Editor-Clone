// SPDX-License-Identifier: MIT

import { FEATURE_MANIFEST_REGISTRY, type FeatureManifestEntry } from '@editor-clone/builder-manifest';
import type { BuilderResolutionDiagnostic, EditorBuildResolution } from '@editor-clone/builder-resolver';
import type {
	BuilderAnalysisBundleSizeItem,
	BuilderAnalysisBundleSizeSummary,
	BuilderAnalysisCategorySummary,
	BuilderAnalysisConflictPair,
	BuilderAnalysisConflictSummary,
	BuilderAnalysisDependencySummary,
	BuilderAnalysisLicenseSummary,
	BuilderAnalysisOptions,
	BuilderAnalysisReport,
	BuilderAnalysisTestingSummary,
	BuilderAnalysisWarning,
} from './types.js';

export type {
	BuilderAnalysisBundleSizeItem,
	BuilderAnalysisBundleSizeSummary,
	BuilderAnalysisCategorySummary,
	BuilderAnalysisConflictPair,
	BuilderAnalysisConflictSummary,
	BuilderAnalysisDependencyEdge,
	BuilderAnalysisDependencySummary,
	BuilderAnalysisLicenseGroup,
	BuilderAnalysisLicensePackage,
	BuilderAnalysisLicenseSummary,
	BuilderAnalysisOptions,
	BuilderAnalysisReport,
	BuilderAnalysisStatus,
	BuilderAnalysisTestingSummary,
	BuilderAnalysisWarning,
	BuilderAnalysisWarningSeverity,
} from './types.js';
export { analyzeBuilderConfig, analyzeResolvedFeatures } from './builderanalysis.js';
export type {
	BuilderAnalysisOptions as LegacyBuilderAnalysisOptions,
	BuilderAnalysisReport as LegacyBuilderAnalysisReport,
} from './builderanalysis.js';

const DEFAULT_GENERATOR = 'editor-clone-builder-analysis';
const DEFAULT_TARGET_BROWSERS = ['chromium', 'firefox', 'webkit'] as const;
const MODERN_TARGET_BROWSERS = new Set(['chromium', 'chrome', 'firefox', 'webkit', 'safari', 'edge']);
const UNSUPPORTED_BROWSER_TARGETS = new Set([
	'ie',
	'ie11',
	'internet-explorer',
	'legacy',
	'opera-mini',
	'android-4',
	'old-safari',
]);
const LEGACY_SENSITIVE_CATEGORIES = new Set(['AI', 'Collaboration', 'Export/Import', 'Files', 'Media']);

export function createBuilderAnalysisReport(options: BuilderAnalysisOptions): BuilderAnalysisReport {
	const registry = options.registry ?? FEATURE_MANIFEST_REGISTRY;
	const byId = new Map(registry.map(entry => [entry.id, entry]));
	const selectedFeatureIds = selectionFor(options.resolution, options.selectedFeatureIds);
	const selected = new Set(selectedFeatureIds);
	const entries = selectedFeatureIds.map(id => byId.get(id)).filter(isFeatureEntry);
	const targetBrowsers = normalizeTargetBrowsers(options.targetBrowsers ?? DEFAULT_TARGET_BROWSERS);
	const categoryBreakdown = analyzeCategories(entries);
	const bundleSize = analyzeBundleSize(options.resolution, entries);
	const dependencies = analyzeDependencies(options.resolution, entries);
	const licenses = analyzeLicenses(options.resolution, entries);
	const testing = analyzeTesting(options.resolution, entries);
	const conflicts = analyzeConflicts(options.resolution, entries, selected);
	const diagnostics = options.resolution.diagnostics;
	const warnings = analyzeWarnings(options.resolution, entries, diagnostics, bundleSize);
	const unsupportedBrowserWarnings = analyzeUnsupportedBrowsers(entries, targetBrowsers);
	const withoutHash = {
		schemaVersion: 1 as const,
		generatedBy: options.generatedBy ?? DEFAULT_GENERATOR,
		status: options.resolution.ok ? ('ready' as const) : ('blocked' as const),
		ok: options.resolution.ok,
		selectedFeatureIds,
		featureCount: selectedFeatureIds.length,
		packageCount: dependencies.packageCount,
		targetBrowsers,
		categoryBreakdown,
		bundleSize,
		dependencies,
		licenses,
		testing,
		conflicts,
		diagnostics,
		warnings,
		unsupportedBrowserWarnings,
		decisionTrace: options.resolution.decisionTrace,
	};
	return {
		...withoutHash,
		contentHash: contentHash(stableJson(withoutHash)),
	};
}

export function createBuilderAnalysisJson(report: BuilderAnalysisReport): string {
	return stableJson(report);
}

export function createBuilderAnalysisSummaryMarkdown(report: BuilderAnalysisReport): string {
	const lines = [
		`# Builder analysis: ${report.status}`,
		'',
		`Selection hash: \`${report.contentHash}\``,
		`Features: ${report.featureCount}`,
		`Packages: ${report.packageCount}`,
		`Bundle estimate: ${report.bundleSize.formattedBytes} (${report.bundleSize.confidence} confidence)`,
		'',
		'## Licenses',
		...report.licenses.groups.map(group => `- ${group.license}: ${group.packageCount} package(s)`),
		'',
		'## Testing coverage tags',
		...report.testing.browserTestTags.map(tag => `- ${tag}`),
	];
	if (report.conflicts.unresolved.length > 0) {
		lines.push('', '## Unresolved conflicts');
		for (const conflict of report.conflicts.unresolved)
			lines.push(`- ${conflict.featureId} vs ${conflict.conflictingFeatureId}: ${conflict.resolution}`);
	}
	if (report.unsupportedBrowserWarnings.length > 0) {
		lines.push('', '## Unsupported browser warnings');
		for (const warning of report.unsupportedBrowserWarnings) lines.push(`- ${warning.message}`);
	}
	return `${lines.join('\n')}\n`;
}

export function formatBuilderAnalysisBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	const kib = bytes / 1024;
	if (kib < 1024) return `${kib.toFixed(0)} KiB`;
	return `${(kib / 1024).toFixed(1)} MiB`;
}

function selectionFor(
	resolution: EditorBuildResolution,
	requestedFeatureIds: readonly string[] | undefined,
): readonly string[] {
	if (resolution.ok) return resolution.config.featureIds;
	return unique(requestedFeatureIds ?? diagnosticsFeatureIds(resolution.diagnostics));
}

function diagnosticsFeatureIds(diagnostics: readonly BuilderResolutionDiagnostic[]): readonly string[] {
	return diagnostics.flatMap(diagnostic => [diagnostic.featureId, diagnostic.relatedFeatureId]).filter(isString);
}

function analyzeCategories(entries: readonly FeatureManifestEntry[]): readonly BuilderAnalysisCategorySummary[] {
	const groups = new Map<string, string[]>();
	for (const entry of entries) groups.set(entry.category, [...(groups.get(entry.category) ?? []), entry.id]);
	return [...groups]
		.map(([category, featureIds]) => ({
			category: category as BuilderAnalysisCategorySummary['category'],
			featureCount: featureIds.length,
			featureIds,
		}))
		.sort((left, right) => left.category.localeCompare(right.category));
}

function analyzeBundleSize(
	resolution: EditorBuildResolution,
	entries: readonly FeatureManifestEntry[],
): BuilderAnalysisBundleSizeSummary {
	const items: BuilderAnalysisBundleSizeItem[] = entries.map(entry => ({
		featureId: entry.id,
		packageName: entry.packageName,
		estimatedBytes: entry.bundleSize.estimatedBytes,
		formattedBytes: formatBuilderAnalysisBytes(entry.bundleSize.estimatedBytes),
		source: entry.bundleSize.source as BuilderAnalysisBundleSizeItem['source'],
		confidence: entry.bundleSize.confidence as BuilderAnalysisBundleSizeItem['confidence'],
	}));
	const estimatedBytes = resolution.ok
		? resolution.config.bundleSize.estimatedBytes
		: items.reduce((sum, item) => sum + item.estimatedBytes, 0);
	const source: BuilderAnalysisBundleSizeSummary['source'] = resolution.ok
		? (resolution.config.bundleSize.source as BuilderAnalysisBundleSizeSummary['source'])
		: entries.every(entry => entry.bundleSize.source === 'source-ts-bytes')
			? 'source-ts-bytes'
			: 'manual';
	const confidence: BuilderAnalysisBundleSizeSummary['confidence'] = resolution.ok
		? (resolution.config.bundleSize.confidence as BuilderAnalysisBundleSizeSummary['confidence'])
		: combinedConfidence(entries);
	return {
		estimatedBytes,
		formattedBytes: formatBuilderAnalysisBytes(estimatedBytes),
		source,
		confidence,
		items,
	};
}

function analyzeDependencies(
	resolution: EditorBuildResolution,
	entries: readonly FeatureManifestEntry[],
): BuilderAnalysisDependencySummary {
	const edges = entries.flatMap(entry => {
		const dependencies = resolution.ok
			? (resolution.config.dependencies[entry.id] ?? entry.dependencies)
			: entry.dependencies;
		return dependencies.map(dependsOnFeatureId => ({ featureId: entry.id, dependsOnFeatureId }));
	});
	const packageNames = resolution.ok ? resolution.config.packageNames : entries.map(entry => entry.packageName);
	return {
		packageNames: unique(packageNames).sort(),
		packageCount: unique(packageNames).length,
		featureDependencyEdges: edges.sort((left, right) =>
			`${left.featureId}:${left.dependsOnFeatureId}`.localeCompare(
				`${right.featureId}:${right.dependsOnFeatureId}`,
			),
		),
		featureDependencyCount: edges.length,
	};
}

function analyzeLicenses(
	resolution: EditorBuildResolution,
	entries: readonly FeatureManifestEntry[],
): BuilderAnalysisLicenseSummary {
	const packages = (resolution.ok ? resolution.config.licenseMetadata : entries.map(entry => entry.license))
		.map(item => ({
			packageName: item.packageName,
			license: item.license,
			packageJsonPath: item.packageJsonPath,
			policyPath: item.policyPath,
		}))
		.sort((left, right) => left.packageName.localeCompare(right.packageName));
	const byLicense = new Map<string, string[]>();
	for (const item of packages)
		byLicense.set(item.license, [...(byLicense.get(item.license) ?? []), item.packageName]);
	const groups = [...byLicense]
		.map(([license, packageNames]) => ({
			license,
			packageCount: packageNames.length,
			packageNames: packageNames.sort(),
		}))
		.sort((left, right) => left.license.localeCompare(right.license));
	return { packages, groups };
}

function analyzeTesting(
	resolution: EditorBuildResolution,
	entries: readonly FeatureManifestEntry[],
): BuilderAnalysisTestingSummary {
	const tags = resolution.ok
		? resolution.config.browserTestTags
		: unique(entries.flatMap(entry => entry.flags.browserTestTags)).sort();
	return {
		browserTestTags: tags,
		phaseTags: tags.filter(tag => tag.startsWith('phase-')).sort(),
		categoryTags: tags.filter(tag => tag.startsWith('category:')).sort(),
		pluginFeatureIds: entries
			.filter(entry => entry.flags.browserTestTags.includes('plugin'))
			.map(entry => entry.id),
		runtimeFeatureIds: entries
			.filter(entry => entry.flags.browserTestTags.includes('runtime'))
			.map(entry => entry.id),
		featuresWithoutBrowserTags: entries
			.filter(entry => entry.flags.browserTestTags.length === 0)
			.map(entry => entry.id),
	};
}

function analyzeConflicts(
	resolution: EditorBuildResolution,
	entries: readonly FeatureManifestEntry[],
	selected: ReadonlySet<string>,
): BuilderAnalysisConflictSummary {
	const declared = new Map<string, BuilderAnalysisConflictPair>();
	for (const entry of entries) {
		for (const conflict of entry.conflicts) {
			if (!selected.has(conflict.featureId)) continue;
			const key = [entry.id, conflict.featureId].sort().join('\u0000');
			if (declared.has(key)) continue;
			declared.set(key, {
				featureId: entry.id,
				conflictingFeatureId: conflict.featureId,
				reason: conflict.reason,
				resolution: conflict.resolution,
			});
		}
	}
	return {
		unresolved: resolution.conflicts,
		declaredForSelection: [...declared.values()].sort((left, right) =>
			`${left.featureId}:${left.conflictingFeatureId}`.localeCompare(
				`${right.featureId}:${right.conflictingFeatureId}`,
			),
		),
	};
}

function analyzeWarnings(
	resolution: EditorBuildResolution,
	entries: readonly FeatureManifestEntry[],
	diagnostics: readonly BuilderResolutionDiagnostic[],
	bundleSize: BuilderAnalysisBundleSizeSummary,
): readonly BuilderAnalysisWarning[] {
	const warnings: BuilderAnalysisWarning[] = diagnostics
		.filter(diagnostic => diagnostic.severity === 'warning')
		.map(diagnostic => ({
			severity: 'warning',
			code: `resolver:${diagnostic.code}`,
			message: diagnostic.message,
			...(diagnostic.featureId ? { featureId: diagnostic.featureId } : {}),
		}));
	for (const entry of entries) {
		if (entry.flags.experimental)
			warnings.push({
				severity: 'warning',
				code: 'feature:experimental',
				message: `Experimental feature selected: ${entry.id}.`,
				featureId: entry.id,
			});
		if (entry.flags.premium)
			warnings.push({
				severity: 'warning',
				code: 'feature:premium',
				message: `Premium feature selected: ${entry.id}; confirm entitlement before distribution.`,
				featureId: entry.id,
			});
	}
	if (bundleSize.confidence === 'low')
		warnings.push({
			severity: 'info',
			code: 'bundle-size:low-confidence',
			message:
				'Bundle size uses source TypeScript byte estimates; treat as directional until a real bundler is attached.',
		});
	if (!resolution.ok)
		warnings.push({
			severity: 'error',
			code: 'resolver:blocked',
			message: 'Analysis is blocked by resolver errors and does not substitute a happy-path configuration.',
		});
	return dedupeWarnings(warnings);
}

function analyzeUnsupportedBrowsers(
	entries: readonly FeatureManifestEntry[],
	targetBrowsers: readonly string[],
): readonly BuilderAnalysisWarning[] {
	const warnings: BuilderAnalysisWarning[] = [];
	const unsupportedTargets = targetBrowsers.filter(target => UNSUPPORTED_BROWSER_TARGETS.has(target));
	const unknownTargets = targetBrowsers.filter(
		target => !UNSUPPORTED_BROWSER_TARGETS.has(target) && !MODERN_TARGET_BROWSERS.has(target),
	);
	for (const target of unsupportedTargets)
		warnings.push({
			severity: 'warning',
			code: 'browser:unsupported-target',
			message: `Target browser "${target}" is outside the builder test matrix; verify manually before release.`,
		});
	for (const target of unknownTargets)
		warnings.push({
			severity: 'info',
			code: 'browser:unknown-target',
			message: `Target browser "${target}" is not named in the builder test matrix; keep release notes explicit.`,
		});
	if (unsupportedTargets.length > 0) {
		const sensitive = entries
			.filter(entry => LEGACY_SENSITIVE_CATEGORIES.has(entry.category))
			.map(entry => entry.id);
		if (sensitive.length > 0)
			warnings.push({
				severity: 'warning',
				code: 'browser:legacy-sensitive-features',
				message: `Legacy target selected with feature(s) that rely on modern async/file/media flows: ${sensitive.join(', ')}.`,
			});
	}
	return dedupeWarnings(warnings);
}

function combinedConfidence(entries: readonly FeatureManifestEntry[]): 'low' | 'medium' | 'high' {
	if (entries.some(entry => entry.bundleSize.confidence === 'low')) return 'low';
	if (entries.some(entry => entry.bundleSize.confidence === 'medium')) return 'medium';
	return 'high';
}

function normalizeTargetBrowsers(values: readonly string[]): readonly string[] {
	const normalized = values.map(value => value.trim().toLowerCase()).filter(value => value.length > 0);
	return unique(normalized.length > 0 ? normalized : DEFAULT_TARGET_BROWSERS).sort();
}

function dedupeWarnings(warnings: readonly BuilderAnalysisWarning[]): readonly BuilderAnalysisWarning[] {
	const seen = new Set<string>();
	const output: BuilderAnalysisWarning[] = [];
	for (const warning of warnings) {
		const key = `${warning.severity}:${warning.code}:${warning.message}:${warning.featureId ?? ''}`;
		if (seen.has(key)) continue;
		seen.add(key);
		output.push(warning);
	}
	return output;
}

function stableJson(value: unknown, indent = ''): string {
	return `${renderStable(value, indent)}\n`;
}

function renderStable(value: unknown, indent = ''): string {
	if (value === null || typeof value !== 'object') return JSON.stringify(value);
	if (Array.isArray(value)) {
		if (value.length === 0) return '[]';
		const childIndent = `${indent}\t`;
		return `[\n${value.map(item => `${childIndent}${renderStable(item, childIndent)}`).join(',\n')}\n${indent}]`;
	}
	const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined);
	if (entries.length === 0) return '{}';
	const childIndent = `${indent}\t`;
	return `{\n${entries
		.sort(([left], [right]) => left.localeCompare(right))
		.map(([key, item]) => `${childIndent}${JSON.stringify(key)}: ${renderStable(item, childIndent)}`)
		.join(',\n')}\n${indent}}`;
}

function contentHash(content: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < content.length; i += 1) {
		hash ^= content.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function unique(values: readonly string[]): string[] {
	return [...new Set(values)];
}

function isFeatureEntry(value: FeatureManifestEntry | undefined): value is FeatureManifestEntry {
	return Boolean(value);
}

function isString(value: string | undefined): value is string {
	return typeof value === 'string' && value.length > 0;
}
