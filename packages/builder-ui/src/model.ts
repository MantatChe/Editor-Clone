// SPDX-License-Identifier: MIT

import {
	FEATURE_MANIFEST_CATEGORIES,
	FEATURE_MANIFEST_REGISTRY,
	type FeatureManifestCategory,
	type FeatureManifestEntry,
} from '@editor-clone/builder-manifest';
import { resolveEditorBuild, type EditorBuildResolution } from '@editor-clone/builder-resolver';
import { BUILDER_PRESETS, type BuilderPreset } from './presets.js';

export interface BuilderFeatureNode {
	readonly manifest: FeatureManifestEntry;
	readonly selected: boolean;
	readonly disabled: boolean;
	readonly disabledReason?: string;
	readonly hidden: boolean;
}

export interface BuilderCategoryNode {
	readonly category: FeatureManifestCategory;
	readonly features: readonly BuilderFeatureNode[];
	readonly visibleFeatures: readonly BuilderFeatureNode[];
	readonly selectedCount: number;
	readonly selectableCount: number;
}

export interface BuilderPresetDiff {
	readonly added: readonly string[];
	readonly removed: readonly string[];
}

export interface BuilderShellState {
	readonly selectedFeatureIds: readonly string[];
	readonly query: string;
	readonly activePresetId: string;
}

export interface BuilderShellSnapshot {
	readonly state: BuilderShellState;
	readonly preset: BuilderPreset;
	readonly categories: readonly BuilderCategoryNode[];
	readonly resolution: EditorBuildResolution;
	readonly diff: BuilderPresetDiff;
}

export interface CreateBuilderShellSnapshotOptions {
	readonly selectedFeatureIds?: readonly string[];
	readonly query?: string;
	readonly activePresetId?: string;
	readonly registry?: readonly FeatureManifestEntry[];
	readonly presets?: readonly BuilderPreset[];
}

export function createBuilderShellSnapshot(options: CreateBuilderShellSnapshotOptions = {}): BuilderShellSnapshot {
	const registry = options.registry ?? FEATURE_MANIFEST_REGISTRY;
	const presets = options.presets ?? BUILDER_PRESETS;
	const preset = presetById(presets, options.activePresetId) ?? presets[0];
	if (!preset) throw new Error('Builder UI requires at least one preset.');
	const baseSelection = options.selectedFeatureIds ?? preset.featureIds;
	const resolution = resolveEditorBuild({ selectedFeatureIds: baseSelection, registry });
	const selectedFeatureIds = resolution.ok
		? resolution.config.featureIds
		: sortFeatureIds(registry, unique(baseSelection));
	const state: BuilderShellState = {
		selectedFeatureIds,
		query: options.query ?? '',
		activePresetId: preset.id,
	};
	const disabledReasons = computeDisabledReasons(registry, selectedFeatureIds);
	return {
		state,
		preset,
		resolution,
		diff: computePresetDiff(registry, selectedFeatureIds, preset.featureIds),
		categories: buildCategories(registry, state.query, new Set(selectedFeatureIds), disabledReasons),
	};
}

export function computePresetDiff(
	registry: readonly FeatureManifestEntry[],
	selectedFeatureIds: readonly string[],
	presetFeatureIds: readonly string[],
): BuilderPresetDiff {
	const selected = new Set(selectedFeatureIds);
	const presetResolution = resolveEditorBuild({ selectedFeatureIds: presetFeatureIds, registry });
	const presetIds = new Set(presetResolution.ok ? presetResolution.config.featureIds : presetFeatureIds);
	return {
		added: sortFeatureIds(
			registry,
			[...selected].filter(id => !presetIds.has(id)),
		),
		removed: sortFeatureIds(
			registry,
			[...presetIds].filter(id => !selected.has(id)),
		),
	};
}

export function selectFeature(
	registry: readonly FeatureManifestEntry[],
	selectedFeatureIds: readonly string[],
	featureId: string,
	selected: boolean,
): readonly string[] {
	const next = new Set(selectedFeatureIds);
	if (selected) next.add(featureId);
	else next.delete(featureId);
	const resolution = resolveEditorBuild({ selectedFeatureIds: [...next], registry });
	return resolution.ok ? resolution.config.featureIds : sortFeatureIds(registry, [...next]);
}

export function selectCategory(
	registry: readonly FeatureManifestEntry[],
	selectedFeatureIds: readonly string[],
	category: FeatureManifestCategory,
	selected: boolean,
	query = '',
): readonly string[] {
	const selectedSet = new Set(selectedFeatureIds);
	const candidates = registry.filter(entry => entry.category === category && matchesQuery(entry, query));
	for (const entry of candidates) {
		if (selected) {
			if (selectedSet.has(entry.id)) continue;
			const resolution = resolveEditorBuild({ selectedFeatureIds: [...selectedSet, entry.id], registry });
			if (!resolution.ok) continue;
			selectedSet.clear();
			for (const featureId of resolution.config.featureIds) selectedSet.add(featureId);
		} else {
			selectedSet.delete(entry.id);
		}
	}
	const resolution = resolveEditorBuild({ selectedFeatureIds: [...selectedSet], registry });
	return resolution.ok ? resolution.config.featureIds : sortFeatureIds(registry, [...selectedSet]);
}

export function presetById(presets: readonly BuilderPreset[], presetId: string | undefined): BuilderPreset | undefined {
	return presets.find(preset => preset.id === presetId);
}

function buildCategories(
	registry: readonly FeatureManifestEntry[],
	query: string,
	selectedFeatureIds: ReadonlySet<string>,
	disabledReasons: ReadonlyMap<string, string>,
): readonly BuilderCategoryNode[] {
	return FEATURE_MANIFEST_CATEGORIES.map(category => {
		const features = registry
			.filter(entry => entry.category === category)
			.map(manifest => {
				const selected = selectedFeatureIds.has(manifest.id);
				const disabledReason = selected ? undefined : disabledReasons.get(manifest.id);
				return {
					manifest,
					selected,
					disabled: Boolean(disabledReason),
					...(disabledReason ? { disabledReason } : {}),
					hidden: !matchesQuery(manifest, query),
				};
			});
		const visibleFeatures = features.filter(feature => !feature.hidden);
		return {
			category,
			features,
			visibleFeatures,
			selectedCount: features.filter(feature => feature.selected).length,
			selectableCount: features.filter(feature => !feature.disabled).length,
		};
	}).filter(category => category.features.length > 0);
}

function computeDisabledReasons(
	registry: readonly FeatureManifestEntry[],
	selectedFeatureIds: readonly string[],
): ReadonlyMap<string, string> {
	const selected = new Set(selectedFeatureIds);
	const output = new Map<string, string>();
	for (const entry of registry) {
		if (selected.has(entry.id)) continue;
		const resolution = resolveEditorBuild({ selectedFeatureIds: [...selected, entry.id], registry });
		if (resolution.ok) continue;
		const directConflict = entry.conflicts.find(conflict => selected.has(conflict.featureId));
		if (directConflict) {
			output.set(entry.id, `${directConflict.reason} ${directConflict.resolution}`);
			continue;
		}
		const conflict = resolution.conflicts[0];
		const diagnostic = resolution.diagnostics.find(item => item.severity === 'error');
		output.set(
			entry.id,
			conflict ? `${conflict.reason} ${conflict.resolution}` : (diagnostic?.message ?? 'Selection rejected.'),
		);
	}
	return output;
}

function matchesQuery(entry: FeatureManifestEntry, query: string): boolean {
	const normalized = normalize(query);
	if (!normalized) return true;
	return [
		entry.id,
		entry.displayName,
		entry.category,
		entry.description,
		entry.packageName,
		entry.packageImport.primaryExport ?? '',
		...entry.packageImport.pluginExports,
		...entry.toolbarItems,
		...entry.flags.browserTestTags,
		...(entry.documentation.readmePath ? [entry.documentation.readmePath] : []),
		...entry.documentation.specPaths,
	]
		.map(normalize)
		.some(value => value.includes(normalized));
}

function sortFeatureIds(registry: readonly FeatureManifestEntry[], featureIds: readonly string[]): readonly string[] {
	const order = new Map(registry.map((entry, index) => [entry.id, index]));
	return unique(featureIds).sort(
		(left, right) => (order.get(left) ?? Number.MAX_SAFE_INTEGER) - (order.get(right) ?? Number.MAX_SAFE_INTEGER),
	);
}

function unique(values: readonly string[]): string[] {
	return [...new Set(values)];
}

function normalize(value: string): string {
	return value.trim().toLowerCase();
}
