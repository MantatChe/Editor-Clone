// SPDX-License-Identifier: MIT

import type { BuilderEncodedState } from '@editor-clone/builder-manifest';
import { encodeBuilderState } from '@editor-clone/builder-manifest';
import type { BuilderResolution, EditorBuildConfig as LegacyEditorBuildConfig } from '@editor-clone/builder-resolver';
import { resolveBuilderConfig } from '@editor-clone/builder-resolver';
import type { EditorBuildResolution } from '@editor-clone/builder-resolver';

type ResolvedEditorBuildConfig = Extract<EditorBuildResolution, { readonly ok: true }>['config'];
type ResolvedFeatureImport = ResolvedEditorBuildConfig['packageImports'][number];
import type { BuilderExportArtifact, BuilderExportBundle, BuilderExportOptions } from './types.js';

export type {
	BuilderExportArtifact,
	BuilderExportArtifactKind,
	BuilderExportBundle,
	BuilderExportLanguage,
	BuilderExportOptions,
} from './types.js';

const DEFAULT_PACKAGE_NAME = '@editor-clone/custom-editor-build';
const DEFAULT_EDITOR_CLASS_NAME = 'CustomEditor';

export function createBuilderExportBundle(options: BuilderExportOptions): BuilderExportBundle {
	const packageName = sanitizePackageName(options.packageName ?? DEFAULT_PACKAGE_NAME);
	const editorClassName = sanitizeIdentifier(options.editorClassName ?? DEFAULT_EDITOR_CLASS_NAME);
	if (!options.resolution.ok) {
		const conflict = options.resolution.conflicts[0];
		const blockedReason = conflict
			? `Cannot preview with both ${conflict.featureId} and ${conflict.conflictingFeatureId}: ${conflict.reason}`
			: (options.resolution.diagnostics.find(diagnostic => diagnostic.severity === 'error')?.message ??
				'Resolver rejected this feature selection.');
		return {
			ok: false,
			packageName,
			editorClassName,
			selectedFeatureIds: [],
			packageNames: [],
			toolbarItems: [],
			diagnostics: options.resolution.diagnostics,
			warnings: [blockedReason],
			artifacts: [],
			contentHash: contentHash(blockedReason),
			blockedReason,
		};
	}

	const config = options.resolution.config;
	const manifest = renderManifest(config, options);
	const module = renderCustomEditorModule(config, { packageName, editorClassName });
	const pkg = renderPackageJson(config, packageName);
	const readme = renderReadme(config, { packageName, editorClassName });
	const artifacts = [
		artifact('manifest', 'builder-config.json', 'json', manifest),
		artifact('module', 'src/custom-editor.ts', 'typescript', module),
		artifact('package', 'package.json', 'json', pkg),
		artifact('readme', 'README.md', 'markdown', readme),
	] as const;
	const warnings = [
		...options.resolution.diagnostics
			.filter(diagnostic => diagnostic.severity === 'warning')
			.map(item => item.message),
		...config.experimentalFeatureIds.map(id => `Experimental feature selected: ${id}.`),
		...config.premiumFeatureIds.map(
			id => `Premium feature selected: ${id}; confirm entitlement before distribution.`,
		),
	];
	return {
		ok: true,
		packageName,
		editorClassName,
		selectedFeatureIds: config.featureIds,
		packageNames: config.packageNames,
		toolbarItems: config.toolbarItems,
		diagnostics: options.resolution.diagnostics,
		warnings,
		artifacts,
		contentHash: contentHash(artifacts.map(item => `${item.filename}\n${item.contentHash}`).join('\n')),
	};
}

export function createBuilderExportSummaryMarkdown(bundle: BuilderExportBundle): string {
	if (!bundle.ok) {
		return [`# Builder export blocked`, '', bundle.blockedReason ?? 'Resolver rejected this selection.'].join('\n');
	}
	return [
		`# ${bundle.packageName}`,
		'',
		`Editor class: \`${bundle.editorClassName}\``,
		`Selection hash: \`${bundle.contentHash}\``,
		'',
		'## Features',
		...bundle.selectedFeatureIds.map(id => `- ${id}`),
		'',
		'## Artifacts',
		...bundle.artifacts.map(item => `- ${item.filename} (${item.bytes} bytes, ${item.contentHash})`),
	].join('\n');
}

function renderManifest(config: ResolvedEditorBuildConfig, options: BuilderExportOptions): string {
	return stableJson({
		schemaVersion: 1,
		generatedBy: options.generatedBy ?? 'editor-clone-builder',
		...(options.presetId ? { presetId: options.presetId } : {}),
		...(options.query ? { query: options.query } : {}),
		featureIds: config.featureIds,
		packageNames: config.packageNames,
		packageImports: config.packageImports,
		pluginConstructors: config.pluginConstructors,
		editorConstructors: config.editorConstructors,
		adapterConstructors: config.adapterConstructors,
		toolbarItems: config.toolbarItems,
		defaultConfig: config.defaultConfig,
		dependencies: config.dependencies,
		conflicts: config.conflicts,
		browserTestTags: config.browserTestTags,
		bundleSize: config.bundleSize,
		licenseMetadata: config.licenseMetadata,
		experimentalFeatureIds: config.experimentalFeatureIds,
		premiumFeatureIds: config.premiumFeatureIds,
		...(options.includeDecisionTrace ? { decisionTrace: options.resolution.decisionTrace } : {}),
	});
}

function renderPackageJson(config: ResolvedEditorBuildConfig, packageName: string): string {
	const dependencies: Record<string, string> = {};
	for (const name of unique(['@editor-clone/classic-editor', ...config.packageNames]))
		dependencies[name] = 'workspace:*';
	return stableJson({
		name: packageName,
		version: '0.1.0',
		private: true,
		type: 'module',
		main: './dist/custom-editor.js',
		types: './dist/custom-editor.d.ts',
		scripts: {
			build: 'tsc -p tsconfig.json',
			typecheck: 'tsc -p tsconfig.json --noEmit',
		},
		dependencies,
		devDependencies: {
			typescript: '^5.9.3',
		},
	});
}

function renderReadme(
	config: ResolvedEditorBuildConfig,
	options: { readonly packageName: string; readonly editorClassName: string },
): string {
	return [
		`# ${options.packageName}`,
		'',
		'Generated by the Editor Clone editor builder from an accepted resolver configuration.',
		'',
		'## Contents',
		'',
		'- `builder-config.json` — deterministic resolved feature manifest.',
		'- `src/custom-editor.ts` — typed ClassicEditor factory with selected plugins and toolbar items.',
		'- `package.json` — workspace dependency list for the generated build.',
		'',
		'## Usage',
		'',
		'```ts',
		`import { create${options.editorClassName}, ${options.editorClassName}Config } from './src/custom-editor.js';`,
		'',
		`const editor = await create${options.editorClassName}(document.querySelector('#editor')!, {`,
		`\t...${options.editorClassName}Config,`,
		"\tinitialData: '<p>Hello.</p>',",
		'});',
		'```',
		'',
		'## Selected features',
		'',
		...config.featureIds.map(id => `- ${id}`),
		'',
		'## License notes',
		'',
		...config.licenseMetadata.map(item => `- ${item.packageName}: ${item.license} (${item.packageJsonPath})`),
	].join('\n');
}

function renderCustomEditorModule(
	config: ResolvedEditorBuildConfig,
	options: { readonly packageName: string; readonly editorClassName: string },
): string {
	const pluginImports = collectPluginImports(config.packageImports);
	const importLines = [
		"import { ClassicEditor, type ClassicEditorConfig } from '@editor-clone/classic-editor';",
		...pluginImports.map(group => `import { ${group.names.join(', ')} } from '${group.importPath}';`),
	];
	const importedPluginNames = new Set(pluginImports.flatMap(group => group.names));
	const pluginNames = config.pluginConstructors
		.map(qualifiedName => sanitizeIdentifier(qualifiedName.slice(qualifiedName.lastIndexOf(':') + 1)))
		.filter(pluginName => importedPluginNames.has(pluginName));
	const defaultConfig = stableJson(config.defaultConfig, '\t');
	const toolbarItems = stableJson(config.toolbarItems, '\t');
	const featureIds = stableJson(config.featureIds, '\t');
	return [
		'// SPDX-License-Identifier: MIT',
		'// Generated by @editor-clone/builder-export. Do not edit by hand unless you fork the build.',
		'',
		...importLines,
		'',
		`export const ${options.editorClassName}FeatureIds = ${featureIds} as const;`,
		`export const ${options.editorClassName}ToolbarItems = ${toolbarItems} as const;`,
		`export const ${options.editorClassName}Plugins = [${pluginNames.join(', ')}] as const;`,
		`export const ${options.editorClassName}DefaultConfig = ${defaultConfig} as const;`,
		'',
		`export const ${options.editorClassName}Config = {`,
		`\t...${options.editorClassName}DefaultConfig,`,
		`\tplugins: ${options.editorClassName}Plugins,`,
		`\ttoolbar: { items: [...${options.editorClassName}ToolbarItems] },`,
		'} satisfies ClassicEditorConfig;',
		'',
		`export function create${options.editorClassName}(`,
		'\tsourceElementOrData: HTMLElement | string | ClassicEditorConfig,',
		'\tconfig: ClassicEditorConfig = {},',
		'): Promise<ClassicEditor> {',
		'\treturn ClassicEditor.create(sourceElementOrData, {',
		`\t\t...${options.editorClassName}Config,`,
		'\t\t...config,',
		`\t\tplugins: config.plugins ?? ${options.editorClassName}Config.plugins,`,
		`\t\ttoolbar: config.toolbar ?? ${options.editorClassName}Config.toolbar,`,
		'\t});',
		'}',
	].join('\n');
}

interface ImportGroup {
	readonly importPath: string;
	readonly names: readonly string[];
}

function collectPluginImports(packageImports: readonly ResolvedFeatureImport[]): readonly ImportGroup[] {
	const byPath = new Map<string, string[]>();
	for (const item of packageImports) {
		for (const plugin of item.pluginExports) {
			const safeName = sanitizeIdentifier(plugin);
			const list = byPath.get(item.importPath) ?? [];
			if (!list.includes(safeName)) list.push(safeName);
			byPath.set(item.importPath, list);
		}
	}
	return [...byPath]
		.map(([importPath, names]) => ({ importPath, names: names.sort() }))
		.filter(group => group.names.length > 0)
		.sort((left, right) => left.importPath.localeCompare(right.importPath));
}

function artifact(
	kind: BuilderExportArtifact['kind'],
	filename: string,
	language: BuilderExportArtifact['language'],
	content: string,
): BuilderExportArtifact {
	return {
		kind,
		filename,
		language,
		content,
		bytes: new TextEncoder().encode(content).byteLength,
		contentHash: contentHash(content),
	};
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

function sanitizeIdentifier(value: string): string {
	const cleaned = value.replace(/[^A-Za-z0-9_$]/g, '_');
	const prefixed = /^[A-Za-z_$]/.test(cleaned) ? cleaned : `_${cleaned}`;
	return prefixed || DEFAULT_EDITOR_CLASS_NAME;
}

function sanitizePackageName(value: string): string {
	const trimmed = value.trim().toLowerCase();
	return /^(@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)$/.test(trimmed)
		? trimmed
		: DEFAULT_PACKAGE_NAME;
}

function unique<T>(values: readonly T[]): readonly T[] {
	return [...new Set(values)];
}

export interface BuilderExportResult {
	readonly typescript: string;
	readonly json: string;
	readonly installCommand: string;
	readonly css: string;
	readonly shareState: string;
}

export interface BuilderConfigExportOptions {
	readonly selected?: readonly string[];
	readonly preset?: string;
	readonly resolution?: BuilderResolution;
	readonly variableName?: string;
}

export function exportBuilderConfig(options: BuilderConfigExportOptions): BuilderExportResult {
	const resolution = options.resolution ?? resolveBuilderConfig(options.selected ?? [], { preset: options.preset });
	const variableName = options.variableName ?? 'editorBuildConfig';
	const state: BuilderEncodedState = { selected: resolution.selectedFeatureIds, preset: options.preset };
	return Object.freeze({
		typescript: generateTypescriptConfig(resolution.config, { variableName }),
		json: JSON.stringify({ ok: resolution.ok, ...resolution.config }, null, 2),
		installCommand: generateInstallCommand(resolution.config),
		css: generateCssImports(resolution.config),
		shareState: encodeBuilderState(state),
	});
}

export function generateTypescriptConfig(
	config: LegacyEditorBuildConfig,
	options: { readonly variableName?: string } = {},
): string {
	const variableName = options.variableName ?? 'editorBuildConfig';
	const importsByPackage = new Map<string, string[]>();
	for (const pluginImport of config.pluginImports) {
		const list = importsByPackage.get(pluginImport.packageName) ?? [];
		list.push(pluginImport.importName);
		importsByPackage.set(pluginImport.packageName, list);
	}
	const importLines = [...importsByPackage.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([packageName, names]) => `import { ${[...new Set(names)].sort().join(', ')} } from '${packageName}';`);
	const pluginNames = config.pluginImports.map(item => item.importName).sort();
	const toolbarItems = config.toolbar;
	return [
		'// Generated by @editor-clone/builder-export. Keep this file reviewed with the selected feature manifest.',
		...importLines,
		'',
		`export const ${variableName} = {`,
		`\tplugins: [${pluginNames.join(', ')}],`,
		`\ttoolbar: { items: ${JSON.stringify(toolbarItems)} },`,
		`\tfeatures: ${JSON.stringify(config.featureIds)},`,
		`\tconfig: ${JSON.stringify(config.defaultConfig, null, 2).replace(/\n/g, '\n\t')},`,
		'} as const;',
		'',
	].join('\n');
}

export function generateInstallCommand(config: LegacyEditorBuildConfig): string {
	return `pnpm add ${config.packages.join(' ')}`;
}

export function generateCssImports(config: LegacyEditorBuildConfig): string {
	return config.cssImports.map(cssImport => `import '${cssImport}';`).join('\n');
}
