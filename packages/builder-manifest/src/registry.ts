// SPDX-License-Identifier: MIT

import { DEFAULT_BUILDER_FEATURES } from './defaultfeatures.js';
import { FEATURE_MANIFEST_REGISTRY } from './generated/registry.js';
import { BUILDER_PRESETS } from './presets.js';
import { FEATURE_MANIFEST_CATEGORIES } from './types.js';
import type {
	BuilderEncodedState,
	BuilderFeatureCategory,
	BuilderFeatureManifest,
	BuilderPresetManifest,
	FeatureManifestCategory,
	FeatureManifestEntry,
	FeatureManifestRegistry,
} from './types.js';

export { FEATURE_MANIFEST_REGISTRY } from './generated/registry.js';

export const BUILDER_CATEGORIES: readonly BuilderFeatureCategory[] = Object.freeze([
	'Core',
	'Inline',
	'Blocks',
	'Lists',
	'Tables',
	'Images',
	'Clipboard',
	'HTML & Markdown',
	'Productivity',
	'Page',
	'Media',
	'Collaboration',
	'Files',
	'Export/Import',
	'AI',
	'Ergonomics',
	'Technical Writing',
	'UI',
	'Adapters',
	'QA',
]);

export interface BuilderFeatureRegistry {
	readonly features: readonly BuilderFeatureManifest[];
	readonly presets: readonly BuilderPresetManifest[];
	get(id: string): BuilderFeatureManifest | undefined;
	getPreset(id: string): BuilderPresetManifest | undefined;
	byCategory(category: BuilderFeatureCategory): readonly BuilderFeatureManifest[];
	ids(): readonly string[];
}

export function createFeatureRegistry(
	features: readonly BuilderFeatureManifest[] = DEFAULT_BUILDER_FEATURES,
	presets: readonly BuilderPresetManifest[] = BUILDER_PRESETS,
): BuilderFeatureRegistry {
	const byId = new Map<string, BuilderFeatureManifest>();
	for (const feature of features) {
		if (byId.has(feature.id)) throw new Error(`builder-manifest:duplicate-feature:${feature.id}`);
		byId.set(feature.id, feature);
	}
	const byPresetId = new Map<string, BuilderPresetManifest>();
	for (const preset of presets) {
		if (byPresetId.has(preset.id)) throw new Error(`builder-manifest:duplicate-preset:${preset.id}`);
		byPresetId.set(preset.id, preset);
	}
	return Object.freeze({
		features: Object.freeze([...features]),
		presets: Object.freeze([...presets]),
		get: (id: string) => byId.get(id),
		getPreset: (id: string) => byPresetId.get(id),
		byCategory: (category: BuilderFeatureCategory) =>
			Object.freeze(features.filter(feature => feature.category === category)),
		ids: () => Object.freeze([...byId.keys()]),
	});
}

export const DEFAULT_BUILDER_FEATURE_REGISTRY = createFeatureRegistry();

export function encodeBuilderState(state: BuilderEncodedState): string {
	return encodeURIComponent(JSON.stringify({ selected: [...state.selected].sort(), preset: state.preset }));
}

export function decodeBuilderState(encoded: string): BuilderEncodedState {
	const parsed = JSON.parse(decodeURIComponent(encoded)) as Partial<BuilderEncodedState>;
	if (!Array.isArray(parsed.selected) || parsed.selected.some(value => typeof value !== 'string')) {
		throw new Error('builder-manifest:invalid-state-selected');
	}
	if (parsed.preset !== undefined && typeof parsed.preset !== 'string') {
		throw new Error('builder-manifest:invalid-state-preset');
	}
	return { selected: parsed.selected, preset: parsed.preset };
}

export function getFeatureManifestIds(
	registry: FeatureManifestRegistry = FEATURE_MANIFEST_REGISTRY,
): readonly string[] {
	return Object.freeze(registry.map(entry => entry.id).sort());
}

export function getFeatureManifestById(
	id: string,
	registry: FeatureManifestRegistry = FEATURE_MANIFEST_REGISTRY,
): FeatureManifestEntry | undefined {
	return registry.find(entry => entry.id === id);
}

export function getFeatureManifestsByCategory(
	category: FeatureManifestCategory,
	registry: FeatureManifestRegistry = FEATURE_MANIFEST_REGISTRY,
): readonly FeatureManifestEntry[] {
	return Object.freeze(registry.filter(entry => entry.category === category));
}

export function getFeatureManifestCategorySummary(
	registry: FeatureManifestRegistry = FEATURE_MANIFEST_REGISTRY,
): Record<FeatureManifestCategory, number> {
	const summary = Object.fromEntries(FEATURE_MANIFEST_CATEGORIES.map(category => [category, 0])) as Record<
		FeatureManifestCategory,
		number
	>;
	for (const entry of registry) summary[entry.category] += 1;
	return summary;
}
