// SPDX-License-Identifier: MIT

import type { FeatureManifestCategory, FeatureManifestEntry } from '@editor-clone/builder-manifest';
import { createBuilderAnalysisReport } from '@editor-clone/builder-analysis';
import { createBuilderExportBundle } from '@editor-clone/builder-export';
import type { BuilderPreset } from './presets.js';
import { BUILDER_PRESETS } from './presets.js';
import { BUILDER_UI_STYLES } from './styles.js';
import {
	createBuilderShellSnapshot,
	presetById,
	selectCategory,
	selectFeature,
	type BuilderShellSnapshot,
	type BuilderShellState,
} from './model.js';

export interface RenderEditorBuilderShellOptions {
	readonly registry?: readonly FeatureManifestEntry[];
	readonly presets?: readonly BuilderPreset[];
	readonly initialPresetId?: string;
	readonly initialSelectedFeatureIds?: readonly string[];
	readonly initialQuery?: string;
	onStateChange?: (snapshot: BuilderShellSnapshot) => void;
}

export interface EditorBuilderShellController {
	readonly root: HTMLElement;
	getSnapshot(): BuilderShellSnapshot;
	setQuery(query: string): void;
	setPreset(presetId: string): void;
	setSelectedFeatureIds(featureIds: readonly string[]): void;
	destroy(): void;
}

export function renderEditorBuilderShell(
	container: HTMLElement,
	options: RenderEditorBuilderShellOptions = {},
): EditorBuilderShellController {
	const registry = options.registry;
	const presets = options.presets ?? BUILDER_PRESETS;
	let state: BuilderShellState = createBuilderShellSnapshot({
		registry,
		presets,
		activePresetId: options.initialPresetId,
		selectedFeatureIds: options.initialSelectedFeatureIds,
		query: options.initialQuery,
	}).state;
	let snapshot = createSnapshot(state);
	const root = element(container.ownerDocument, 'main', 'editor-builder-shell');

	function createSnapshot(nextState: BuilderShellState): BuilderShellSnapshot {
		return createBuilderShellSnapshot({
			registry,
			presets,
			activePresetId: nextState.activePresetId,
			query: nextState.query,
			selectedFeatureIds: nextState.selectedFeatureIds,
		});
	}

	function rerender(nextState = state): void {
		state = nextState;
		snapshot = createSnapshot(state);
		root.replaceChildren(renderFrame(container.ownerDocument, snapshot, presets, actions));
		options.onStateChange?.(snapshot);
	}

	const actions = {
		setQuery(query: string): void {
			rerender({ ...state, query });
		},
		setPreset(presetId: string): void {
			const preset = presetById(presets, presetId);
			if (!preset) return;
			const next = createBuilderShellSnapshot({ registry, presets, activePresetId: preset.id });
			rerender(next.state);
		},
		setFeature(featureId: string, selected: boolean): void {
			rerender({
				...state,
				selectedFeatureIds: selectFeature(
					snapshotRegistry(snapshot),
					state.selectedFeatureIds,
					featureId,
					selected,
				),
			});
		},
		setCategory(category: string, selected: boolean): void {
			rerender({
				...state,
				selectedFeatureIds: selectCategory(
					snapshotRegistry(snapshot),
					state.selectedFeatureIds,
					category as FeatureManifestCategory,
					selected,
					state.query,
				),
			});
		},
	};

	installStyles(container.ownerDocument);
	rerender(state);
	container.replaceChildren(root);

	return {
		root,
		getSnapshot: () => snapshot,
		setQuery: actions.setQuery,
		setPreset: actions.setPreset,
		setSelectedFeatureIds(featureIds: readonly string[]): void {
			rerender({ ...state, selectedFeatureIds: featureIds });
		},
		destroy(): void {
			container.replaceChildren();
		},
	};
}

function renderFrame(
	document: Document,
	snapshot: BuilderShellSnapshot,
	presets: readonly BuilderPreset[],
	actions: {
		readonly setQuery: (query: string) => void;
		readonly setPreset: (presetId: string) => void;
		readonly setFeature: (featureId: string, selected: boolean) => void;
		readonly setCategory: (category: string, selected: boolean) => void;
	},
): HTMLElement {
	const frame = element(document, 'div', 'editor-builder-frame');
	const configStack = element(document, 'div', 'editor-builder-config-stack');
	configStack.append(
		renderPresetRail(document, snapshot, presets, actions),
		renderMain(document, snapshot, actions),
		renderSidebar(document, snapshot),
	);
	frame.append(renderHero(document, snapshot), configStack);
	return frame;
}

function renderHero(document: Document, snapshot: BuilderShellSnapshot): HTMLElement {
	const hero = element(document, 'section', 'editor-builder-hero');
	const copy = element(document, 'div', 'editor-builder-hero__copy');
	copy.append(
		textElement(document, 'div', 'editor-builder-eyebrow', 'Clean-room build planner'),
		textElement(document, 'h1', 'editor-builder-title', 'Choose your editor surface'),
		textElement(
			document,
			'p',
			'editor-builder-subtitle',
			'Pick a foundation, refine the feature graph, then validate the live preview and export bundle.',
		),
	);
	const stats = element(document, 'div', 'editor-builder-summary');
	stats.append(
		renderStat(document, String(snapshot.state.selectedFeatureIds.length), 'features'),
		renderStat(
			document,
			String(snapshot.resolution.ok ? snapshot.resolution.config.toolbarItems.length : 0),
			'toolbar items',
		),
		renderStat(
			document,
			snapshot.resolution.ok ? formatBytes(snapshot.resolution.config.bundleSize.estimatedBytes) : 'blocked',
			'estimate',
		),
	);
	hero.append(copy, stats);
	return hero;
}

function renderPresetRail(
	document: Document,
	snapshot: BuilderShellSnapshot,
	presets: readonly BuilderPreset[],
	actions: {
		readonly setPreset: (presetId: string) => void;
	},
): HTMLElement {
	const rail = element(document, 'aside', 'editor-builder-preset-rail');
	const header = element(document, 'header', 'editor-builder-preset-rail__header');
	header.append(
		textElement(document, 'h2', '', 'Presets'),
		textElement(document, 'p', '', "Select the foundation for your editor's functionality."),
	);

	const presetField = element(document, 'div', 'editor-builder-field editor-builder-field--preset-select');
	const presetLabel = textElement(document, 'label', '', 'Preset');
	presetLabel.setAttribute('for', 'editor-builder-preset');
	const presetSelect = element(document, 'select') as HTMLSelectElement;
	presetSelect.id = 'editor-builder-preset';
	for (const preset of presets) {
		const option = element(document, 'option') as HTMLOptionElement;
		option.value = preset.id;
		option.textContent = preset.name;
		option.selected = preset.id === snapshot.state.activePresetId;
		presetSelect.append(option);
	}
	presetSelect.addEventListener('change', () => actions.setPreset(presetSelect.value));
	presetField.append(presetLabel, presetSelect);

	const list = element(document, 'div', 'editor-builder-preset-list');
	for (const preset of presets) list.append(renderPresetCard(document, preset, snapshot, actions.setPreset));
	rail.append(header, presetField, list);
	return rail;
}

function renderPresetCard(
	document: Document,
	preset: BuilderPreset,
	snapshot: BuilderShellSnapshot,
	setPreset: (presetId: string) => void,
): HTMLElement {
	const selected = preset.id === snapshot.state.activePresetId;
	const card = element(
		document,
		'button',
		`editor-builder-preset-card${selected ? ' is-selected' : ''}`,
	) as HTMLButtonElement;
	card.type = 'button';
	card.setAttribute('aria-pressed', String(selected));
	card.setAttribute('data-editor-builder-preset-id', preset.id);
	card.addEventListener('click', () => setPreset(preset.id));

	const art = element(document, 'div', 'editor-builder-preset-art');
	art.setAttribute('aria-hidden', 'true');
	art.append(
		element(document, 'span', 'editor-builder-preset-art__panel'),
		element(document, 'span', 'editor-builder-preset-art__spark'),
		element(document, 'span', 'editor-builder-preset-art__line'),
	);

	const copy = element(document, 'span', 'editor-builder-preset-card__copy');
	copy.append(
		textElement(document, 'strong', '', preset.name),
		textElement(document, 'span', '', preset.description),
		textElement(
			document,
			'em',
			'',
			`${preset.featureIds.length} starter feature${preset.featureIds.length === 1 ? '' : 's'}`,
		),
	);
	card.append(art, copy);
	return card;
}

function renderMain(
	document: Document,
	snapshot: BuilderShellSnapshot,
	actions: {
		readonly setQuery: (query: string) => void;
		readonly setFeature: (featureId: string, selected: boolean) => void;
		readonly setCategory: (category: string, selected: boolean) => void;
	},
): HTMLElement {
	const main = element(document, 'section', 'editor-builder-main');
	const header = element(document, 'header', 'editor-builder-main-header');
	const headerCopy = element(document, 'div', 'editor-builder-main-header__copy');
	headerCopy.append(
		textElement(document, 'div', 'editor-builder-eyebrow', 'Features'),
		textElement(document, 'h2', '', 'Tune the package graph'),
		textElement(
			document,
			'p',
			'',
			'Dependency and conflict checks run on every change; the preview rebuilds only from accepted configurations.',
		),
	);
	header.append(headerCopy, renderFeatureSearch(document, snapshot, actions.setQuery));
	main.append(header);
	const visibleCategories = snapshot.categories.filter(category => category.visibleFeatures.length > 0);
	if (visibleCategories.length === 0) {
		main.append(
			textElement(document, 'div', 'editor-builder-empty editor-builder-card', 'No features match the current search.'),
		);
		return main;
	}
	for (const category of visibleCategories) main.append(renderCategory(document, category, actions));
	return main;
}

function renderFeatureSearch(
	document: Document,
	snapshot: BuilderShellSnapshot,
	setQuery: (query: string) => void,
): HTMLElement {
	const searchField = element(document, 'div', 'editor-builder-field editor-builder-field--search');
	const searchLabel = textElement(document, 'label', '', 'Search features');
	searchLabel.setAttribute('for', 'editor-builder-search');
	const search = element(document, 'input') as HTMLInputElement;
	search.id = 'editor-builder-search';
	search.type = 'search';
	search.value = snapshot.state.query;
	search.placeholder = 'e.g. document, image, AI';
	search.addEventListener('input', () => setQuery(search.value));
	searchField.append(searchLabel, search);
	return searchField;
}

function renderCategory(
	document: Document,
	category: BuilderShellSnapshot['categories'][number],
	actions: {
		readonly setCategory: (category: string, selected: boolean) => void;
		readonly setFeature: (featureId: string, selected: boolean) => void;
	},
): HTMLElement {
	const section = element(document, 'section', 'editor-builder-category editor-builder-card');
	const header = element(document, 'header', 'editor-builder-category-header');
	const titleBox = element(document, 'div');
	titleBox.append(
		textElement(document, 'h2', 'editor-builder-category-title', category.category),
		textElement(
			document,
			'div',
			'editor-builder-category-meta',
			`${category.selectedCount}/${category.features.length} selected · ${category.visibleFeatures.length} visible`,
		),
	);
	const actionsBox = element(document, 'div', 'editor-builder-category-actions');
	const selectAll = button(document, 'Select visible', () => actions.setCategory(category.category, true));
	const clear = button(document, 'Clear visible', () => actions.setCategory(category.category, false));
	actionsBox.append(selectAll, clear);
	header.append(titleBox, actionsBox);
	const list = element(document, 'div', 'editor-builder-list');
	for (const feature of category.visibleFeatures) list.append(renderFeature(document, feature, actions.setFeature));
	section.append(header, list);
	return section;
}

function renderFeature(
	document: Document,
	feature: BuilderShellSnapshot['categories'][number]['features'][number],
	setFeature: (featureId: string, selected: boolean) => void,
): HTMLElement {
	const label = element(document, 'label', 'editor-builder-feature');
	label.setAttribute('data-editor-builder-feature-id', feature.manifest.id);
	if (feature.disabled) label.setAttribute('aria-disabled', 'true');
	const checkbox = element(document, 'input') as HTMLInputElement;
	checkbox.type = 'checkbox';
	checkbox.checked = feature.selected;
	checkbox.disabled = feature.disabled;
	checkbox.addEventListener('change', () => setFeature(feature.manifest.id, checkbox.checked));
	const body = element(document, 'div');
	const title = element(document, 'div', 'editor-builder-feature-title');
	title.append(document.createTextNode(feature.manifest.displayName));
	title.append(textElement(document, 'span', 'editor-builder-feature-id', feature.manifest.id));
	if (feature.manifest.flags.experimental)
		title.append(textElement(document, 'span', 'editor-builder-pill is-experimental', 'experimental'));
	if (feature.manifest.flags.premium)
		title.append(textElement(document, 'span', 'editor-builder-pill is-premium', 'premium'));
	body.append(
		title,
		textElement(document, 'p', 'editor-builder-feature-desc', feature.manifest.description),
		renderFeaturePills(document, feature.manifest),
	);
	if (feature.disabledReason)
		body.append(textElement(document, 'div', 'editor-builder-disabled-note', feature.disabledReason));
	label.append(checkbox, body);
	return label;
}

function renderFeaturePills(document: Document, manifest: FeatureManifestEntry): HTMLElement {
	const pills = element(document, 'div', 'editor-builder-pills');
	pills.append(textElement(document, 'span', 'editor-builder-pill', manifest.packageName));
	if (manifest.toolbarItems.length > 0)
		pills.append(textElement(document, 'span', 'editor-builder-pill', `toolbar: ${manifest.toolbarItems.join(', ')}`));
	if (manifest.dependencies.length > 0)
		pills.append(textElement(document, 'span', 'editor-builder-pill', `deps: ${manifest.dependencies.length}`));
	for (const tag of manifest.flags.browserTestTags.slice(0, 3))
		pills.append(textElement(document, 'span', 'editor-builder-pill', tag));
	return pills;
}

function renderSidebar(document: Document, snapshot: BuilderShellSnapshot): HTMLElement {
	const sidebar = element(document, 'aside', 'editor-builder-sidebar');
	sidebar.append(
		renderPresetPanel(document, snapshot),
		renderResolutionPanel(document, snapshot),
		renderAnalysisPanel(document, snapshot),
		renderExportPanel(document, snapshot),
		renderTracePanel(document, snapshot),
	);
	return sidebar;
}

function renderPresetPanel(document: Document, snapshot: BuilderShellSnapshot): HTMLElement {
	const panel = element(document, 'section', 'editor-builder-panel editor-builder-card');
	panel.append(
		textElement(document, 'h2', '', snapshot.preset.name),
		textElement(document, 'p', '', snapshot.preset.description),
	);
	const list = element(document, 'ul', 'editor-builder-diff');
	if (snapshot.diff.added.length === 0 && snapshot.diff.removed.length === 0) {
		list.append(textElement(document, 'li', '', 'No differences from preset.'));
	} else {
		for (const id of snapshot.diff.added) list.append(textElement(document, 'li', 'is-added', `Added ${id}`));
		for (const id of snapshot.diff.removed) list.append(textElement(document, 'li', 'is-removed', `Removed ${id}`));
	}
	panel.append(list);
	return panel;
}

function renderResolutionPanel(document: Document, snapshot: BuilderShellSnapshot): HTMLElement {
	const panel = element(document, 'section', 'editor-builder-panel editor-builder-card');
	panel.append(
		textElement(document, 'h2', '', 'Resolver'),
		textElement(
			document,
			'p',
			snapshot.resolution.ok ? 'editor-builder-valid' : 'editor-builder-invalid',
			snapshot.resolution.ok
				? 'Configuration accepted before preview.'
				: 'Configuration rejected before preview.',
		),
	);
	const list = element(document, 'ul', 'editor-builder-diagnostics');
	if (snapshot.resolution.diagnostics.length === 0) {
		list.append(textElement(document, 'li', '', 'No diagnostics.'));
	} else {
		for (const diagnostic of snapshot.resolution.diagnostics) {
			list.append(
				textElement(document, 'li', `is-${diagnostic.severity}`, `${diagnostic.code}: ${diagnostic.message}`),
			);
		}
	}
	panel.append(list);
	return panel;
}

function renderAnalysisPanel(document: Document, snapshot: BuilderShellSnapshot): HTMLElement {
	const report = createBuilderAnalysisReport({
		resolution: snapshot.resolution,
		selectedFeatureIds: snapshot.state.selectedFeatureIds,
	});
	const panel = element(document, 'section', 'editor-builder-panel editor-builder-card editor-builder-analysis-panel');
	panel.append(
		textElement(document, 'h2', '', 'Build analysis'),
		textElement(
			document,
			'p',
			report.ok ? 'editor-builder-valid' : 'editor-builder-invalid',
			report.ok
				? `${report.featureCount} features · ${report.packageCount} packages · ${report.bundleSize.formattedBytes}`
				: 'Blocked by resolver; no happy-path replacement was analyzed.',
		),
	);

	const metrics = element(document, 'div', 'editor-builder-analysis-grid');
	metrics.append(
		renderAnalysisMetric(document, 'Feature count', String(report.featureCount)),
		renderAnalysisMetric(
			document,
			'Bundle estimate',
			`${report.bundleSize.formattedBytes} · ${report.bundleSize.confidence}`,
		),
		renderAnalysisMetric(document, 'Dependencies', `${report.dependencies.featureDependencyCount} edges`),
		renderAnalysisMetric(
			document,
			'Licenses',
			report.licenses.groups.map(group => group.license).join(', ') || 'none',
		),
	);
	panel.append(metrics);

	panel.append(
		renderAnalysisList(
			document,
			'License summary',
			report.licenses.groups.map(group => `${group.license}: ${group.packageCount} package(s)`),
			'No license metadata.',
		),
		renderAnalysisList(
			document,
			'Testing coverage tags',
			report.testing.browserTestTags.slice(0, 10),
			'No browser-test tags.',
		),
		renderAnalysisList(
			document,
			'Known conflicts',
			[
				...report.conflicts.declaredForSelection.map(
					conflict => `${conflict.featureId} ↔ ${conflict.conflictingFeatureId}: ${conflict.resolution}`,
				),
				...report.conflicts.unresolved.map(
					conflict => `${conflict.featureId} ↔ ${conflict.conflictingFeatureId}: unresolved`,
				),
			],
			'No selected conflicts.',
		),
		renderAnalysisList(
			document,
			'Unsupported browser warnings',
			report.unsupportedBrowserWarnings.map(warning => warning.message),
			'No unsupported browser warnings for Chromium/Firefox/WebKit targets.',
		),
	);
	return panel;
}

function renderAnalysisMetric(document: Document, label: string, value: string): HTMLElement {
	const metric = element(document, 'div', 'editor-builder-analysis-metric');
	metric.append(textElement(document, 'span', '', label), textElement(document, 'strong', '', value));
	return metric;
}

function renderAnalysisList(
	document: Document,
	title: string,
	items: readonly string[],
	emptyText: string,
): HTMLElement {
	const section = element(document, 'section', 'editor-builder-analysis-section');
	section.append(textElement(document, 'h3', '', title));
	const list = element(document, 'ul', 'editor-builder-diagnostics');
	if (items.length === 0) list.append(textElement(document, 'li', '', emptyText));
	else for (const item of items) list.append(textElement(document, 'li', '', item));
	section.append(list);
	return section;
}

function renderExportPanel(document: Document, snapshot: BuilderShellSnapshot): HTMLElement {
	const bundle = createBuilderExportBundle({
		resolution: snapshot.resolution,
		includeDecisionTrace: true,
		presetId: snapshot.state.activePresetId,
		query: snapshot.state.query,
	});
	const panel = element(document, 'section', 'editor-builder-panel editor-builder-card editor-builder-export-panel');
	panel.append(
		textElement(document, 'h2', '', 'Build export'),
		textElement(
			document,
			'p',
			bundle.ok ? 'editor-builder-valid' : 'editor-builder-invalid',
			bundle.ok ? `Ready · ${bundle.artifacts.length} artifacts · ${bundle.contentHash}` : 'Blocked by resolver.',
		),
	);
	if (!bundle.ok) {
		panel.append(
			textElement(document, 'div', 'editor-builder-disabled-note', bundle.blockedReason ?? 'Export blocked.'),
		);
		return panel;
	}
	if (bundle.warnings.length > 0) {
		const warnings = element(document, 'ul', 'editor-builder-diagnostics');
		for (const warning of bundle.warnings) warnings.append(textElement(document, 'li', 'is-warning', warning));
		panel.append(warnings);
	}
	const list = element(document, 'div', 'editor-builder-export-list');
	for (const artifact of bundle.artifacts) {
		const item = element(document, 'details', 'editor-builder-export-artifact') as HTMLDetailsElement;
		const summary = element(document, 'summary');
		summary.append(
			document.createTextNode(artifact.filename),
			textElement(
				document,
				'span',
				'editor-builder-feature-id',
				`${artifact.bytes} bytes · ${artifact.contentHash}`,
			),
		);
		const code = element(document, 'textarea', 'editor-builder-export-code') as HTMLTextAreaElement;
		code.readOnly = true;
		code.spellcheck = false;
		code.value = artifact.content;
		code.setAttribute('aria-label', `${artifact.filename} generated content`);
		item.append(summary, code);
		list.append(item);
	}
	panel.append(list);
	return panel;
}

function renderTracePanel(document: Document, snapshot: BuilderShellSnapshot): HTMLElement {
	const panel = element(document, 'section', 'editor-builder-panel editor-builder-card');
	panel.append(textElement(document, 'h2', '', 'Decision trace'));
	const list = element(document, 'ol', 'editor-builder-trace');
	for (const line of snapshot.resolution.decisionTrace.slice(-8)) list.append(textElement(document, 'li', '', line));
	panel.append(list);
	return panel;
}

function renderStat(document: Document, value: string, label: string): HTMLElement {
	const stat = element(document, 'div', 'editor-builder-stat');
	stat.append(textElement(document, 'strong', '', value), textElement(document, 'span', '', label));
	return stat;
}

function button(document: Document, label: string, onClick: () => void): HTMLButtonElement {
	const item = element(document, 'button', 'editor-builder-button') as HTMLButtonElement;
	item.type = 'button';
	item.textContent = label;
	item.addEventListener('click', onClick);
	return item;
}

function textElement<K extends keyof HTMLElementTagNameMap>(
	document: Document,
	tagName: K,
	className: string,
	text: string,
): HTMLElementTagNameMap[K] {
	const item = element(document, tagName, className);
	item.textContent = text;
	return item;
}

function element<K extends keyof HTMLElementTagNameMap>(
	document: Document,
	tagName: K,
	className = '',
): HTMLElementTagNameMap[K] {
	const item = document.createElement(tagName);
	if (className) item.className = className;
	return item;
}

function installStyles(document: Document): void {
	if (document.getElementById('editor-builder-ui-styles')) return;
	const style = document.createElement('style');
	style.id = 'editor-builder-ui-styles';
	style.textContent = BUILDER_UI_STYLES;
	document.head.append(style);
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	const kib = bytes / 1024;
	if (kib < 1024) return `${kib.toFixed(0)} KiB`;
	return `${(kib / 1024).toFixed(1)} MiB`;
}

function snapshotRegistry(snapshot: BuilderShellSnapshot): readonly FeatureManifestEntry[] {
	return snapshot.categories.flatMap(category => category.features.map(feature => feature.manifest));
}
