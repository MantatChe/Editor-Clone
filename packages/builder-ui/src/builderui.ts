// SPDX-License-Identifier: MIT

import {
	BUILDER_CATEGORIES,
	DEFAULT_BUILDER_FEATURE_REGISTRY,
	encodeBuilderState,
	type BuilderFeatureCategory,
	type BuilderFeatureManifest,
	type BuilderFeatureRegistry,
} from '@editor-clone/builder-manifest';
import { analyzeBuilderConfig, type LegacyBuilderAnalysisReport } from '@editor-clone/builder-analysis';
import { exportBuilderConfig, type BuilderExportResult } from '@editor-clone/builder-export';
import { resolveBuilderConfig, type BuilderResolution } from '@editor-clone/builder-resolver';

export interface BuilderViewModelOptions {
	readonly selected?: readonly string[];
	readonly preset?: string;
	readonly registry?: BuilderFeatureRegistry;
}

export interface BuilderViewModel {
	readonly registry: BuilderFeatureRegistry;
	readonly selected: readonly string[];
	readonly preset?: string;
	readonly resolution: BuilderResolution;
	readonly analysis: LegacyBuilderAnalysisReport;
	readonly exported: BuilderExportResult;
	readonly shareState: string;
}

export function createBuilderViewModel(options: BuilderViewModelOptions = {}): BuilderViewModel {
	const registry = options.registry ?? DEFAULT_BUILDER_FEATURE_REGISTRY;
	const resolution = resolveBuilderConfig(options.selected ?? [], { preset: options.preset, registry });
	const analysis = analyzeBuilderConfig({ resolution });
	const exported = exportBuilderConfig({ resolution, preset: options.preset });
	return Object.freeze({
		registry,
		selected: Object.freeze([...resolution.selectedFeatureIds]),
		preset: options.preset,
		resolution,
		analysis,
		exported,
		shareState: encodeBuilderState({ selected: resolution.selectedFeatureIds, preset: options.preset }),
	});
}

export function toggleFeature(model: BuilderViewModel, featureId: string, checked?: boolean): BuilderViewModel {
	const selected = new Set(model.resolution.requestedFeatureIds);
	const shouldSelect = checked ?? !selected.has(featureId);
	if (shouldSelect) selected.add(featureId);
	else selected.delete(featureId);
	return createBuilderViewModel({ registry: model.registry, selected: [...selected], preset: model.preset });
}

export function selectPreset(model: BuilderViewModel, preset?: string): BuilderViewModel {
	return createBuilderViewModel({ registry: model.registry, preset, selected: [] });
}

export function renderBuilderSummary(model: BuilderViewModel): string {
	const errors = [
		...model.resolution.conflicts.map(conflict => conflict.message),
		...model.resolution.unknownFeatures.map(unknown => `Unknown feature: ${unknown.featureId}`),
	];
	return [
		`Features: ${model.analysis.featureCount}`,
		`Packages: ${model.analysis.packageCount}`,
		`Estimated JS: ${model.analysis.estimatedSizeKb} kB`,
		`License: ${Object.entries(model.analysis.licenseSummary)
			.map(([license, count]) => `${license}×${count}`)
			.join(', ')}`,
		`Status: ${model.resolution.ok ? 'valid' : 'invalid'}`,
		...errors,
	].join('\n');
}

export function groupFeaturesByCategory(
	features: readonly BuilderFeatureManifest[],
): Readonly<Record<BuilderFeatureCategory, readonly BuilderFeatureManifest[]>> {
	const grouped = Object.fromEntries(
		BUILDER_CATEGORIES.map(category => [category, [] as BuilderFeatureManifest[]]),
	) as unknown as Record<BuilderFeatureCategory, BuilderFeatureManifest[]>;
	for (const feature of features) grouped[feature.category].push(feature);
	for (const category of BUILDER_CATEGORIES)
		grouped[category].sort((a, b) => a.displayName.localeCompare(b.displayName));
	return grouped;
}

export function renderFeatureTreeHtml(model: BuilderViewModel): string {
	const grouped = groupFeaturesByCategory(model.registry.features);
	const selected = new Set(model.selected);
	return BUILDER_CATEGORIES.map(category => {
		const items = grouped[category]
			.map(feature => {
				const checked = selected.has(feature.id) ? ' checked' : '';
				return `<label class="builder-feature" data-feature-row="${escapeHtml(feature.id)}"><input type="checkbox" data-feature-id="${escapeHtml(feature.id)}"${checked}> <span>${escapeHtml(feature.displayName)}</span><small>${escapeHtml(feature.packageName)}</small></label>`;
			})
			.join('');
		return `<section class="builder-category" data-category="${escapeHtml(category)}"><h3>${escapeHtml(category)}</h3>${items}</section>`;
	}).join('');
}

function escapeHtml(value: string): string {
	return value.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char);
}
