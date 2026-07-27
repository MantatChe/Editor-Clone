#!/usr/bin/env node
// SPDX-License-Identifier: MIT

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format as formatWithPrettier } from 'prettier';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const PACKAGES_DIR = join(ROOT, 'packages');
const REGISTRY_FILE = join(PACKAGES_DIR, 'builder-manifest', 'src', 'generated', 'registry.ts');
const CHECK = process.argv.includes('--check');

const CATEGORIES = [
	'Core',
	'Inline',
	'Blocks',
	'Lists',
	'Tables',
	'Images',
	'Clipboard',
	'HTML/Markdown',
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
];

const DISPLAY_OVERRIDES = {
	api: 'API',
	ai: 'AI',
	gfm: 'GFM',
	html: 'HTML',
	i18n: 'i18n',
	json: 'JSON',
	pdf: 'PDF',
	ui: 'UI',
	url: 'URL',
	vue: 'Vue',
};

const CATEGORY_OVERRIDES = {
	accessibility: 'QA',
	admonition: 'Technical Writing',
	'ai-chat': 'AI',
	'ai-core': 'AI',
	'ai-quick-actions': 'AI',
	'ai-review': 'AI',
	'ai-translate': 'AI',
	alignment: 'Inline',
	'asset-manager': 'Files',
	'auto-text-transform': 'Productivity',
	autoformat: 'Productivity',
	'basic-styles': 'Inline',
	'block-quote': 'Blocks',
	'block-selection': 'Ergonomics',
	'block-toolbar': 'UI',
	bookmark: 'Productivity',
	'builder-analysis': 'QA',
	'builder-export': 'UI',
	'builder-manifest': 'Core',
	'builder-preview': 'UI',
	'builder-resolver': 'Core',
	'builder-ui': 'UI',
	'classic-editor': 'Adapters',
	clipboard: 'Clipboard',
	'cloud-services-client': 'Collaboration',
	'code-block': 'Technical Writing',
	'collaboration-core': 'Collaboration',
	color: 'Inline',
	'command-palette': 'Productivity',
	comments: 'Collaboration',
	'content-minimap': 'Page',
	'contextual-toolbar': 'UI',
	core: 'Core',
	details: 'Technical Writing',
	diagnostics: 'QA',
	diagram: 'Technical Writing',
	'document-outline': 'Page',
	'document-title': 'Page',
	'drag-handle': 'Ergonomics',
	'email-helper': 'Productivity',
	emoji: 'Productivity',
	engine: 'Core',
	enter: 'Core',
	'export-pdf': 'Export/Import',
	'export-word': 'Export/Import',
	'find-and-replace': 'Productivity',
	'floating-toolbar': 'UI',
	font: 'Inline',
	footnote: 'Technical Writing',
	'full-page-html': 'HTML/Markdown',
	'gap-cursor': 'Ergonomics',
	'general-html-support': 'HTML/Markdown',
	'hard-break': 'Ergonomics',
	heading: 'Blocks',
	'headless-editor': 'Adapters',
	highlight: 'Inline',
	'horizontal-line': 'Blocks',
	'html-comment': 'HTML/Markdown',
	'html-embed': 'HTML/Markdown',
	image: 'Images',
	'image-caption': 'Images',
	'image-resize': 'Images',
	'image-style': 'Images',
	'import-word': 'Export/Import',
	indent: 'Blocks',
	'insert-date-time': 'Productivity',
	'invisible-characters': 'Ergonomics',
	'json-data': 'Core',
	'line-height': 'Inline',
	link: 'Inline',
	list: 'Lists',
	'list-properties': 'Lists',
	'markdown-gfm': 'HTML/Markdown',
	math: 'Technical Writing',
	'media-embed': 'Media',
	'media-embed-resize': 'Media',
	mention: 'Productivity',
	'metadata-validator': 'QA',
	'multi-level-list': 'Lists',
	'page-break': 'Page',
	pagination: 'Page',
	paragraph: 'Blocks',
	'paste-from-office': 'Clipboard',
	placeholder: 'Ergonomics',
	react: 'Adapters',
	'real-time-collaboration': 'Collaboration',
	'remove-format': 'Inline',
	'revision-history': 'Collaboration',
	'rich-embed-card': 'Media',
	'select-all': 'Productivity',
	'show-blocks': 'Ergonomics',
	'source-editing': 'HTML/Markdown',
	'special-characters': 'Productivity',
	'static-renderer': 'Adapters',
	style: 'Blocks',
	table: 'Tables',
	'table-of-contents': 'Page',
	'text-part-language': 'Technical Writing',
	'todo-list': 'Lists',
	'track-changes': 'Collaboration',
	'trailing-node': 'Ergonomics',
	typing: 'Core',
	ui: 'UI',
	undo: 'Productivity',
	'upload-adapter-base64': 'Files',
	'upload-adapter-simple': 'Files',
	'upload-adapter-uploadcare-like': 'Files',
	utils: 'Core',
	vue: 'Adapters',
	watchdog: 'Core',
	widget: 'UI',
	'word-count': 'Productivity',
};

const TOOLBAR_OVERRIDES = {
	'basic-styles': ['bold', 'italic', 'underline', 'strikethrough', 'code', 'subscript', 'superscript'],
	clipboard: ['paste'],
	color: ['fontColor', 'fontBackgroundColor'],
	font: ['fontFamily', 'fontSize'],
	link: ['link', 'unlink'],
	list: ['bulletedList', 'numberedList', 'definitionList'],
	'list-properties': ['listStyle', 'listProperties'],
	'todo-list': ['todoList'],
	'multi-level-list': ['multiLevelList'],
	image: ['insertImage', 'imageAltText', 'imageLink', 'optimizeImage'],
	'image-caption': ['toggleImageCaption'],
	'image-resize': ['resizeImage'],
	'image-style': ['imageStyle'],
	'html-embed': ['htmlEmbed'],
	'media-embed': ['mediaEmbed'],
	'media-embed-resize': ['resizeMediaEmbed'],
	'source-editing': ['sourceEditing', 'enhancedSourceEditing'],
	'export-pdf': ['exportPdf'],
	'export-word': ['exportWord'],
	'import-word': ['importWord'],
	'ai-chat': ['aiChat'],
	'ai-quick-actions': ['aiQuickActions'],
	'ai-review': ['aiReview'],
	'ai-translate': ['aiTranslate'],
	comments: ['comment'],
	'track-changes': ['trackChanges'],
	'revision-history': ['revisionHistory'],
	undo: ['undo', 'redo'],
	'find-and-replace': ['findAndReplace'],
};

const CONFLICT_OVERRIDES = {
	'upload-adapter-base64': [
		{
			featureId: 'upload-adapter-simple',
			reason: 'Base64 uploads inline file payloads while the simple adapter expects remote upload URLs.',
			resolution: 'Choose either inline base64 storage or remote uploads for a single image upload pipeline.',
		},
		{
			featureId: 'upload-adapter-uploadcare-like',
			reason: 'Base64 uploads bypass the external picker/upload provider flow.',
			resolution: 'Choose either inline base64 storage or the external provider adapter.',
		},
	],
	'upload-adapter-simple': [
		{
			featureId: 'upload-adapter-base64',
			reason: 'The simple adapter expects remote upload URLs while base64 uploads inline file payloads.',
			resolution: 'Choose one upload strategy for the image upload pipeline.',
		},
	],
	'upload-adapter-uploadcare-like': [
		{
			featureId: 'upload-adapter-base64',
			reason: 'The external provider adapter owns picker/upload state while base64 uploads inline file payloads.',
			resolution: 'Choose one upload strategy for the image upload pipeline.',
		},
	],
};

const SPEC_OVERRIDES = {
	'builder-analysis': ['specs/phase-23/build-analysis.md'],
	'builder-export': ['specs/phase-23/build-export-artifacts.md'],
	'builder-manifest': ['specs/phase-23/feature-manifest-registry.md'],
	'builder-preview': ['specs/phase-23/live-preview-sandbox.md'],
	'builder-resolver': ['specs/phase-23/dependency-conflict-resolver.md'],
	'builder-ui': ['specs/phase-23/builder-ui-shell.md'],
};
const SPEC_INFERENCE_BLOCKLIST = {
	ui: new Set([
		'specs/phase-23/build-analysis.md',
		'specs/phase-23/build-export-artifacts.md',
		'specs/phase-23/builder-ui-shell.md',
	]),
};

const EXPERIMENTAL_CATEGORIES = new Set(['AI', 'Collaboration', 'QA']);
const EXPERIMENTAL_PACKAGES = new Set([
	'builder-analysis',
	'builder-export',
	'builder-manifest',
	'builder-preview',
	'builder-resolver',
	'builder-ui',
	'diagnostics',
	'metadata-validator',
]);
const RUNTIME_ONLY_PACKAGES = new Set([
	'builder-analysis',
	'core',
	'engine',
	'utils',
	'ui',
	'builder-export',
	'builder-manifest',
	'builder-resolver',
	'metadata-validator',
	'watchdog',
]);
const EDITOR_EXPORTS = new Set(['ClassicEditor', 'HeadlessEditor']);
const ADAPTER_EXPORT_RE = /(?:Adapter|Renderer)$/;
const EXPORT_EXCLUDE_RE =
	/(?:Command|DialogView|DropdownView|View|Controller|Manager|DataProcessor|Registry|Collection|Factory|Config|Handler)$/;
const EXPLICIT_PLUGIN_EXPORTS = {
	clipboard: [
		'Clipboard',
		'ClipboardAccess',
		'ClipboardPipeline',
		'ClipboardUI',
		'DragDropPipeline',
		'PasteMarkdown',
	],
	'command-palette': ['CommandPalette', 'CommandPaletteRegistry'],
	image: ['Image', 'ImageAlt', 'ImageLink', 'ImageOptimizer'],
	'source-editing': ['SourceEditing', 'EnhancedSourceEditing'],
};

async function main() {
	const packageDirs = listPackageDirs();
	const packageIdByName = new Map(packageDirs.map(dir => [readPackageJson(dir).name, dir]));
	const specs = listSpecs();
	const manifests = packageDirs.map(dir => buildManifest(dir, packageIdByName, specs));
	const outputs = new Map();
	for (const manifest of manifests) {
		outputs.set(join(PACKAGES_DIR, manifest.id, 'builder-manifest.ts'), await renderPackageManifest(manifest));
	}
	outputs.set(REGISTRY_FILE, await renderRegistry(manifests));

	const stale = [];
	for (const [file, content] of outputs) {
		if (CHECK) {
			const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
			if (current !== content) stale.push(relative(ROOT, file));
		} else {
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, content);
		}
	}

	if (stale.length > 0) {
		console.error('Builder manifest registry is stale. Regenerate with:');
		console.error('  node tools/scripts/generate-builder-manifest.mjs');
		for (const file of stale) console.error(`  stale: ${file}`);
		process.exit(1);
	}
	console.log(
		CHECK
			? `Builder manifest registry check: PASS (${manifests.length} packages)`
			: `Builder manifest registry generated (${manifests.length} packages)`,
	);
}

function listPackageDirs() {
	return readdirSync(PACKAGES_DIR)
		.filter(dir => existsSync(join(PACKAGES_DIR, dir, 'package.json')))
		.sort();
}

function readPackageJson(dir) {
	return JSON.parse(readFileSync(join(PACKAGES_DIR, dir, 'package.json'), 'utf8'));
}

function buildManifest(dir, packageIdByName, specs) {
	const packageJson = readPackageJson(dir);
	const indexText = readIfExists(join(PACKAGES_DIR, dir, 'src', 'index.ts'));
	const defaultExports = [...indexText.matchAll(/export\s+\{\s*default\s+as\s+([A-Za-z0-9_]+)/g)].map(
		match => match[1],
	);
	const pluginExports = pluginExportsFor(dir, defaultExports);
	const editorExports = defaultExports.filter(name => EDITOR_EXPORTS.has(name));
	const adapterExports = defaultExports.filter(name => ADAPTER_EXPORT_RE.test(name));
	const dependencies = workspaceDependencies(packageJson, packageIdByName);
	const category = CATEGORY_OVERRIDES[dir] ?? inferCategory(dir);
	const specPaths = specsForPackage(dir, specs);
	const primaryExport = pluginExports[0] ?? editorExports[0] ?? adapterExports[0];
	const toolbarItems = toolbarItemsFor(dir, pluginExports);
	const browserTestTags = browserTagsFor(dir, category, pluginExports, specPaths);
	return {
		id: dir,
		displayName: displayName(dir),
		category,
		description: packageJson.description ?? `${displayName(dir)} feature package.`,
		packageName: packageJson.name,
		packageImport: {
			packageName: packageJson.name,
			importPath: packageJson.name,
			...(primaryExport ? { primaryExport } : {}),
			pluginExports,
			editorExports,
			adapterExports,
		},
		toolbarItems,
		defaultConfig: {},
		dependencies,
		conflicts: (CONFLICT_OVERRIDES[dir] ?? []).filter(conflict =>
			packageIdByName.has(`@editor-clone/${conflict.featureId}`),
		),
		flags: {
			premium: false,
			experimental: EXPERIMENTAL_CATEGORIES.has(category) || EXPERIMENTAL_PACKAGES.has(dir),
			browserTestTags,
		},
		bundleSize: {
			estimatedBytes: sourceBytes(join(PACKAGES_DIR, dir, 'src')),
			source: 'source-ts-bytes',
			confidence: 'low',
		},
		license: {
			packageName: packageJson.name,
			license: packageJson.license ?? 'UNLICENSED',
			packageJsonPath: `packages/${dir}/package.json`,
			policyPath: 'LICENSE-POLICY.md',
		},
		documentation: {
			...(existsSync(join(PACKAGES_DIR, dir, 'README.md')) ? { readmePath: `packages/${dir}/README.md` } : {}),
			specPaths,
		},
	};
}

function pluginExportsFor(dir, defaultExports) {
	if (RUNTIME_ONLY_PACKAGES.has(dir)) return [];
	if (EXPLICIT_PLUGIN_EXPORTS[dir]) return EXPLICIT_PLUGIN_EXPORTS[dir].filter(name => defaultExports.includes(name));
	return defaultExports.filter(name => {
		if (EDITOR_EXPORTS.has(name)) return false;
		if (ADAPTER_EXPORT_RE.test(name)) return false;
		if (EXPORT_EXCLUDE_RE.test(name)) return false;
		if (name.endsWith('Editing') || name.endsWith('UI')) return false;
		if (name === 'Plugin' || name === 'Command' || name === 'Editor' || name === 'Context') return false;
		return /^[A-Z]/.test(name);
	});
}

function workspaceDependencies(packageJson, packageIdByName) {
	const deps = { ...(packageJson.dependencies ?? {}), ...(packageJson.peerDependencies ?? {}) };
	return Object.keys(deps)
		.filter(name => packageIdByName.has(name))
		.map(name => packageIdByName.get(name))
		.filter(id => id !== packageJson.name.replace('@editor-clone/', ''))
		.sort();
}

function toolbarItemsFor(dir, pluginExports) {
	if (TOOLBAR_OVERRIDES[dir]) return TOOLBAR_OVERRIDES[dir];
	if (pluginExports.length === 0) return [];
	return [camelCase(dir)];
}

function browserTagsFor(dir, category, pluginExports, specPaths) {
	const tags = new Set([`package:${dir}`, `category:${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`]);
	if (pluginExports.length > 0) tags.add('plugin');
	if (RUNTIME_ONLY_PACKAGES.has(dir)) tags.add('runtime');
	for (const specPath of specPaths) {
		const match = specPath.match(/specs\/phase-(\d+)\//);
		if (match) tags.add(`phase-${match[1]}`);
	}
	return [...tags].sort();
}

function inferCategory(dir) {
	if (dir.startsWith('ai-')) return 'AI';
	if (dir.includes('image')) return 'Images';
	if (dir.includes('table')) return 'Tables';
	if (dir.includes('list')) return 'Lists';
	if (dir.includes('html') || dir.includes('markdown') || dir.includes('source')) return 'HTML/Markdown';
	if (dir.includes('media')) return 'Media';
	if (dir.includes('export') || dir.includes('import')) return 'Export/Import';
	if (dir.includes('upload') || dir.includes('asset')) return 'Files';
	if (dir.includes('toolbar') || dir === 'widget') return 'UI';
	if (dir === 'react' || dir === 'vue') return 'Adapters';
	return 'Productivity';
}

function listSpecs() {
	const specsRoot = join(ROOT, 'specs');
	const output = [];
	walk(specsRoot, file => {
		if (file.endsWith('.md')) output.push(relative(ROOT, file).replaceAll('\\', '/'));
	});
	return output.sort();
}

function specsForPackage(dir, specs) {
	const overridden = SPEC_OVERRIDES[dir] ?? [];
	const blocklist = SPEC_INFERENCE_BLOCKLIST[dir] ?? new Set();
	const normalizedDir = normalizeSlug(dir);
	const inferred = specs.filter(specPath => {
		if (blocklist.has(specPath)) return false;
		const fileSlug = normalizeSlug(basename(specPath, '.md'));
		return fileSlug === normalizedDir || fileSlug.includes(normalizedDir) || normalizedDir.includes(fileSlug);
	});
	return [...new Set([...overridden, ...inferred])].sort();
}

function sourceBytes(srcDir) {
	if (!existsSync(srcDir)) return 0;
	let total = 0;
	walk(srcDir, file => {
		if (file.includes(`${srcDir}/generated/`)) return;
		if (file.endsWith('.ts') || file.endsWith('.tsx')) total += readFileSync(file).byteLength;
	});
	return total;
}

function walk(root, onFile) {
	if (!existsSync(root)) return;
	for (const entry of readdirSync(root)) {
		const file = join(root, entry);
		const stat = statSync(file);
		if (stat.isDirectory()) walk(file, onFile);
		else onFile(file);
	}
}

function readIfExists(file) {
	return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

function displayName(dir) {
	return dir
		.split('-')
		.map(part => DISPLAY_OVERRIDES[part] ?? part.charAt(0).toUpperCase() + part.slice(1))
		.join(' ');
}

function camelCase(dir) {
	const [first = '', ...rest] = dir.split('-');
	return first + rest.map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('');
}

function normalizeSlug(value) {
	return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

async function renderPackageManifest(manifest) {
	const typeRef = manifest.id === 'builder-manifest' ? './src/index.js' : '../builder-manifest/src/index.js';
	return formatTs(`// SPDX-License-Identifier: MIT
// Generated by tools/scripts/generate-builder-manifest.mjs. Do not edit by hand.

export const builderManifest = ${formatJson(manifest)} as const satisfies import('${typeRef}').FeatureManifestEntry;
`);
}

async function renderRegistry(manifests) {
	return formatTs(`// SPDX-License-Identifier: MIT
// Generated by tools/scripts/generate-builder-manifest.mjs. Do not edit by hand.

import { defineFeatureManifestRegistry } from '../define.js';
import type { FeatureManifestRegistry } from '../types.js';

export const FEATURE_MANIFEST_REGISTRY: FeatureManifestRegistry = defineFeatureManifestRegistry(${formatJson(manifests)} as const);
`);
}

function formatJson(value) {
	return JSON.stringify(value, null, '\t');
}

async function formatTs(source) {
	return formatWithPrettier(source, {
		parser: 'typescript',
		useTabs: true,
		tabWidth: 4,
		endOfLine: 'lf',
		printWidth: 120,
		singleQuote: true,
		trailingComma: 'all',
		arrowParens: 'avoid',
		semi: true,
	});
}

await main();
