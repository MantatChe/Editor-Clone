// SPDX-License-Identifier: MIT

import {
	DEFAULT_BUILDER_FEATURE_REGISTRY,
	type BuilderFeatureManifest,
	type BuilderFeatureRegistry,
} from '@editor-clone/builder-manifest';

export interface BuilderResolverOptions {
	readonly registry?: BuilderFeatureRegistry;
	readonly preset?: string;
	readonly force?: boolean;
}

export interface BuilderConflict {
	readonly featureId: string;
	readonly conflictsWith: string;
	readonly message: string;
}

export interface BuilderUnknownFeature {
	readonly featureId: string;
	readonly source: 'selected' | 'preset' | 'dependency';
}

export interface EditorBuildConfig {
	readonly featureIds: readonly string[];
	readonly packages: readonly string[];
	readonly pluginImports: readonly BuilderPluginImport[];
	readonly toolbar: readonly string[];
	readonly cssImports: readonly string[];
	readonly defaultConfig: Record<string, unknown>;
}

export interface BuilderPluginImport {
	readonly packageName: string;
	readonly importName: string;
	readonly featureId: string;
}

export interface BuilderResolution {
	readonly ok: boolean;
	readonly selectedFeatureIds: readonly string[];
	readonly requestedFeatureIds: readonly string[];
	readonly autoSelectedFeatureIds: readonly string[];
	readonly features: readonly BuilderFeatureManifest[];
	readonly conflicts: readonly BuilderConflict[];
	readonly unknownFeatures: readonly BuilderUnknownFeature[];
	readonly config: EditorBuildConfig;
	readonly trace: readonly string[];
}

interface AddOptions {
	readonly source: 'selected' | 'preset' | 'dependency';
	readonly requestedBy?: string;
}

export function resolveBuilderConfig(
	selectedFeatureIds: readonly string[] = [],
	options: BuilderResolverOptions = {},
): BuilderResolution {
	const registry = options.registry ?? DEFAULT_BUILDER_FEATURE_REGISTRY;
	const requested = new Set<string>();
	const selected = new Set<string>();
	const autoSelected = new Set<string>();
	const unknownFeatures: BuilderUnknownFeature[] = [];
	const trace: string[] = [];

	const addFeature = (id: string, addOptions: AddOptions): void => {
		const feature = registry.get(id);
		const preset = registry.getPreset(id);
		if (!feature && preset) {
			trace.push(`expand preset alias ${id}`);
			for (const presetFeatureId of preset.featureIds) {
				addFeature(presetFeatureId, { source: 'preset', requestedBy: id });
			}
			return;
		}
		if (!feature) {
			unknownFeatures.push({ featureId: id, source: addOptions.source });
			trace.push(`unknown ${id} from ${addOptions.source}`);
			return;
		}
		if (addOptions.source !== 'dependency') requested.add(id);
		if (selected.has(id)) return;
		selected.add(id);
		if (addOptions.source === 'dependency') autoSelected.add(id);
		trace.push(
			addOptions.source === 'dependency'
				? `auto-select ${id} required by ${addOptions.requestedBy ?? 'unknown'}`
				: `select ${id} from ${addOptions.source}`,
		);
		for (const dependencyId of feature.dependencies ?? []) {
			addFeature(dependencyId, { source: 'dependency', requestedBy: id });
		}
	};

	if (options.preset) {
		const preset = registry.getPreset(options.preset);
		if (!preset) {
			unknownFeatures.push({ featureId: options.preset, source: 'preset' });
			trace.push(`unknown preset ${options.preset}`);
		} else {
			trace.push(`apply preset ${options.preset}`);
			for (const featureId of preset.featureIds) {
				addFeature(featureId, { source: 'preset', requestedBy: options.preset });
			}
		}
	}
	for (const featureId of selectedFeatureIds) {
		addFeature(featureId, { source: 'selected' });
	}

	const features = [...selected]
		.map(id => registry.get(id))
		.filter((feature): feature is BuilderFeatureManifest => Boolean(feature))
		.sort((a, b) => a.id.localeCompare(b.id));
	const selectedIds = features.map(feature => feature.id);
	const selectedIdSet = new Set(selectedIds);
	const conflicts = collectConflicts(features, selectedIdSet);
	const config = createEditorBuildConfig(features);
	return Object.freeze({
		ok: (options.force ?? false) || (unknownFeatures.length === 0 && conflicts.length === 0),
		selectedFeatureIds: Object.freeze(selectedIds),
		requestedFeatureIds: Object.freeze([...requested].sort()),
		autoSelectedFeatureIds: Object.freeze([...autoSelected].filter(id => !requested.has(id)).sort()),
		features: Object.freeze(features),
		conflicts: Object.freeze(conflicts),
		unknownFeatures: Object.freeze(unknownFeatures),
		config,
		trace: Object.freeze(trace),
	});
}

export function collectConflicts(
	features: readonly BuilderFeatureManifest[],
	selectedIdSet = new Set(features.map(feature => feature.id)),
): readonly BuilderConflict[] {
	const conflicts: BuilderConflict[] = [];
	const seen = new Set<string>();
	for (const feature of features) {
		for (const conflictId of feature.conflicts ?? []) {
			if (!selectedIdSet.has(conflictId)) continue;
			const key = [feature.id, conflictId].sort().join('\u0000');
			if (seen.has(key)) continue;
			seen.add(key);
			conflicts.push({
				featureId: feature.id,
				conflictsWith: conflictId,
				message: `${feature.displayName} cannot be enabled together with ${conflictId}`,
			});
		}
	}
	return conflicts.sort((a, b) =>
		`${a.featureId}:${a.conflictsWith}`.localeCompare(`${b.featureId}:${b.conflictsWith}`),
	);
}

export function createEditorBuildConfig(features: readonly BuilderFeatureManifest[]): EditorBuildConfig {
	const packages = new Set<string>();
	const toolbar: string[] = [];
	const toolbarSeen = new Set<string>();
	const cssImports = new Set<string>();
	const defaultConfig: Record<string, unknown> = {};
	const pluginImports: BuilderPluginImport[] = [];
	const pluginSeen = new Set<string>();

	for (const feature of features) {
		packages.add(feature.packageName);
		if (feature.importName && feature.packageName !== '@editor-clone/builder-manifest') {
			const key = `${feature.packageName}:${feature.importName}`;
			if (!pluginSeen.has(key)) {
				pluginSeen.add(key);
				pluginImports.push({
					packageName: feature.packageName,
					importName: feature.importName,
					featureId: feature.id,
				});
			}
		}
		for (const item of feature.toolbarItems ?? []) {
			if (toolbarSeen.has(item)) continue;
			toolbarSeen.add(item);
			toolbar.push(item);
		}
		for (const cssImport of feature.cssImports ?? []) cssImports.add(cssImport);
		if (feature.defaultConfig) {
			defaultConfig[feature.id] = feature.defaultConfig;
		}
	}

	return Object.freeze({
		featureIds: Object.freeze(features.map(feature => feature.id)),
		packages: Object.freeze([...packages].sort()),
		pluginImports: Object.freeze(
			pluginImports.sort((a, b) =>
				`${a.packageName}:${a.importName}`.localeCompare(`${b.packageName}:${b.importName}`),
			),
		),
		toolbar: Object.freeze(toolbar),
		cssImports: Object.freeze([...cssImports].sort()),
		defaultConfig: Object.freeze(defaultConfig),
	});
}

import {
	FEATURE_MANIFEST_REGISTRY,
	type FeatureConflict,
	type FeatureManifestEntry,
	type FeatureManifestJsonObject,
} from '@editor-clone/builder-manifest';
import type {
	BuilderResolutionDiagnostic,
	BuilderResolutionErrorDetails,
	BuilderResolvedConflict,
	EditorBuildConfig as LegacyEditorBuildConfig,
	EditorBuildResolution,
	FeatureConflictPreference,
	ResolveEditorBuildOptions,
} from './types.js';

export class BuilderResolutionError extends Error {
	readonly details: BuilderResolutionErrorDetails;

	constructor(details: BuilderResolutionErrorDetails) {
		super(
			details.diagnostics.map(item => `${item.code}: ${item.message}`).join('\n') || 'Builder resolution failed',
		);
		this.name = 'BuilderResolutionError';
		this.details = details;
	}
}

export function resolveEditorBuild(options: ResolveEditorBuildOptions): EditorBuildResolution {
	const registry = options.registry ?? FEATURE_MANIFEST_REGISTRY;
	const byId = new Map(registry.map(entry => [entry.id, entry] as const));
	const selected = new Set<string>();
	const explicit = new Set<string>();
	const diagnostics: BuilderResolutionDiagnostic[] = [];
	const decisionTrace: string[] = [];
	const excluded = new Set(options.excludedFeatureIds ?? []);
	const seenInput = new Set<string>();

	for (const id of options.selectedFeatureIds) {
		if (seenInput.has(id)) {
			diagnostics.push({
				severity: 'error',
				code: 'duplicate-selection',
				featureId: id,
				message: `Feature ${id} was selected more than once.`,
			});
			continue;
		}
		seenInput.add(id);
	}

	const addFeature = (id: string, requestedBy?: string): void => {
		const entry = byId.get(id);
		if (!entry) {
			diagnostics.push({
				severity: 'error',
				code: 'unknown-feature',
				featureId: id,
				message: `Unknown feature ${id}.`,
			});
			return;
		}
		if (excluded.has(id)) {
			diagnostics.push({
				severity: 'error',
				code: requestedBy ? 'dependency-excluded' : 'excluded-feature-selected',
				featureId: id,
				relatedFeatureId: requestedBy,
				message: requestedBy
					? `Feature ${requestedBy} depends on excluded feature ${id}.`
					: `Selected feature ${id} is excluded.`,
			});
			return;
		}
		if (selected.has(id)) return;
		selected.add(id);
		if (requestedBy) decisionTrace.push(`Auto-selected ${id} because ${requestedBy} depends on it.`);
		for (const dependency of entry.dependencies) addFeature(dependency, id);
	};

	for (const id of seenInput) {
		explicit.add(id);
		addFeature(id);
	}

	applyConflictPreferences(selected, options.conflictPreferences ?? [], diagnostics, decisionTrace);
	const conflicts = collectLegacyConflicts(selected, byId, options.conflictPreferences ?? []);
	for (const conflict of conflicts) {
		diagnostics.push({
			severity: 'error',
			code: 'unresolved-conflict',
			featureId: conflict.featureId,
			relatedFeatureId: conflict.conflictingFeatureId,
			message: `Cannot preview with both ${conflict.featureId} and ${conflict.conflictingFeatureId}: ${conflict.reason}`,
		});
	}

	const entries = orderLegacyFeatures([...selected], byId)
		.map(id => byId.get(id))
		.filter(isFeatureEntry);
	const config = createLegacyEditorBuildConfig(entries);
	const ok = diagnostics.every(item => item.severity !== 'error') && conflicts.length === 0;
	decisionTrace.push(ok ? 'Configuration accepted for preview.' : 'Configuration rejected before preview.');
	const details = { diagnostics: Object.freeze(diagnostics), conflicts, decisionTrace: Object.freeze(decisionTrace) };
	return ok ? Object.freeze({ ok: true, config, ...details }) : Object.freeze({ ok: false, ...details });
}

export function resolveEditorBuildConfig(options: ResolveEditorBuildOptions): LegacyEditorBuildConfig {
	const resolution = resolveEditorBuild(options);
	if (!resolution.ok) {
		throw new BuilderResolutionError({
			diagnostics: resolution.diagnostics,
			conflicts: resolution.conflicts,
			decisionTrace: resolution.decisionTrace,
		});
	}
	return resolution.config;
}

function applyConflictPreferences(
	selected: Set<string>,
	preferences: readonly FeatureConflictPreference[],
	diagnostics: BuilderResolutionDiagnostic[],
	decisionTrace: string[],
): void {
	for (const preference of preferences) {
		if (!selected.has(preference.keepFeatureId) || !selected.has(preference.removeFeatureId)) {
			diagnostics.push({
				severity: 'warning',
				code: 'stale-conflict-preference',
				featureId: preference.keepFeatureId,
				relatedFeatureId: preference.removeFeatureId,
				message: `Conflict preference ${preference.keepFeatureId}/${preference.removeFeatureId} did not match selected features.`,
			});
			continue;
		}
		selected.delete(preference.removeFeatureId);
		decisionTrace.push(
			`Kept ${preference.keepFeatureId} and removed ${preference.removeFeatureId}${preference.note ? `: ${preference.note}` : ''}.`,
		);
	}
}

function collectLegacyConflicts(
	selected: ReadonlySet<string>,
	byId: ReadonlyMap<string, FeatureManifestEntry>,
	preferences: readonly FeatureConflictPreference[],
): readonly BuilderResolvedConflict[] {
	const preferenceKeys = new Set(preferences.map(item => `${item.keepFeatureId}\u0000${item.removeFeatureId}`));
	const conflicts: BuilderResolvedConflict[] = [];
	const seen = new Set<string>();
	for (const featureId of selected) {
		const entry = byId.get(featureId);
		if (!entry) continue;
		for (const conflict of entry.conflicts) {
			if (!selected.has(conflict.featureId)) continue;
			if (preferenceKeys.has(`${featureId}\u0000${conflict.featureId}`)) continue;
			const key = [featureId, conflict.featureId].sort().join('\u0000');
			if (seen.has(key)) continue;
			seen.add(key);
			conflicts.push({
				featureId,
				conflictingFeatureId: conflict.featureId,
				reason: conflict.reason,
				resolution: conflict.resolution,
				choices: Object.freeze([
					{
						keepFeatureId: featureId,
						removeFeatureId: conflict.featureId,
						label: `Keep ${featureId}`,
					},
					{
						keepFeatureId: conflict.featureId,
						removeFeatureId: featureId,
						label: `Keep ${conflict.featureId}`,
					},
				]),
			});
		}
	}
	return Object.freeze(
		conflicts.sort((a, b) =>
			`${a.featureId}:${a.conflictingFeatureId}`.localeCompare(`${b.featureId}:${b.conflictingFeatureId}`),
		),
	);
}

function createLegacyEditorBuildConfig(entries: readonly FeatureManifestEntry[]): LegacyEditorBuildConfig {
	const packageNames = entries.map(entry => entry.packageName).sort();
	const packageImports = entries.map(entry => ({
		featureId: entry.id,
		packageName: entry.packageImport.packageName,
		importPath: entry.packageImport.importPath,
		primaryExport: entry.packageImport.primaryExport,
		pluginExports: entry.packageImport.pluginExports,
		editorExports: entry.packageImport.editorExports,
		adapterExports: entry.packageImport.adapterExports,
	}));
	const pluginConstructors = uniqueFlat(entries, entry =>
		entry.packageImport.pluginExports.map(exportName => `${entry.packageName}:${exportName}`),
	);
	const editorConstructors = uniqueFlat(entries, entry =>
		entry.packageImport.editorExports.map(exportName => `${entry.packageName}:${exportName}`),
	);
	const adapterConstructors = uniqueFlat(entries, entry =>
		entry.packageImport.adapterExports.map(exportName => `${entry.packageName}:${exportName}`),
	);
	const toolbarItems = uniqueFlat(entries, entry => entry.toolbarItems);
	const defaultConfig = entries.reduce<Record<string, unknown>>((accumulator, entry) => {
		if (Object.keys(entry.defaultConfig).length > 0) accumulator[entry.id] = entry.defaultConfig;
		return accumulator;
	}, {}) as FeatureManifestJsonObject;
	const dependencies = Object.fromEntries(entries.map(entry => [entry.id, entry.dependencies]));
	const conflicts = Object.fromEntries(
		entries.map(entry => [entry.id, entry.conflicts] as [string, readonly FeatureConflict[]]),
	);
	const browserTestTags = uniqueFlat(entries, entry => entry.flags.browserTestTags);
	const licenseMetadata = entries.map(entry => entry.license);
	const experimentalFeatureIds = entries.filter(entry => entry.flags.experimental).map(entry => entry.id);
	const premiumFeatureIds = entries.filter(entry => entry.flags.premium).map(entry => entry.id);
	return Object.freeze({
		featureIds: Object.freeze(entries.map(entry => entry.id)),
		packageNames: Object.freeze(packageNames),
		packageImports: Object.freeze(packageImports),
		pluginConstructors: Object.freeze(pluginConstructors),
		editorConstructors: Object.freeze(editorConstructors),
		adapterConstructors: Object.freeze(adapterConstructors),
		toolbarItems: Object.freeze(toolbarItems),
		defaultConfig,
		dependencies,
		conflicts,
		browserTestTags: Object.freeze(browserTestTags),
		bundleSize: Object.freeze({
			estimatedBytes: entries.reduce((sum, entry) => sum + entry.bundleSize.estimatedBytes, 0),
			source: 'feature-manifest-sum',
			confidence: entries.some(entry => entry.bundleSize.confidence === 'low') ? 'low' : 'medium',
		}),
		licenseMetadata: Object.freeze(licenseMetadata),
		experimentalFeatureIds: Object.freeze(experimentalFeatureIds),
		premiumFeatureIds: Object.freeze(premiumFeatureIds),
	});
}

function orderLegacyFeatures(
	ids: readonly string[],
	byId: ReadonlyMap<string, FeatureManifestEntry>,
): readonly string[] {
	const rank = new Map(['utils', 'engine', 'core', 'ui', 'paragraph'].map((id, index) => [id, index] as const));
	return [...ids].sort((a, b) => {
		const rankA = rank.get(a) ?? 1000;
		const rankB = rank.get(b) ?? 1000;
		if (rankA !== rankB) return rankA - rankB;
		const entryA = byId.get(a);
		const entryB = byId.get(b);
		const sizeA = entryA?.dependencies.length ?? 0;
		const sizeB = entryB?.dependencies.length ?? 0;
		if (sizeA !== sizeB) return sizeA - sizeB;
		return a.localeCompare(b);
	});
}

function uniqueFlat<T>(
	entries: readonly FeatureManifestEntry[],
	read: (entry: FeatureManifestEntry) => readonly T[],
): T[] {
	const out: T[] = [];
	for (const entry of entries) {
		for (const value of read(entry)) if (!out.includes(value)) out.push(value);
	}
	return out;
}

function isFeatureEntry(entry: FeatureManifestEntry | undefined): entry is FeatureManifestEntry {
	return Boolean(entry);
}
