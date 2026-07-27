// SPDX-License-Identifier: MIT

export const FEATURE_MANIFEST_CATEGORIES = Object.freeze([
	'Core',
	'Inline',
	'Blocks',
	'Lists',
	'Tables',
	'Images',
	'Clipboard',
	'HTML & Markdown',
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
] as const);

export type FeatureManifestCategory = (typeof FEATURE_MANIFEST_CATEGORIES)[number];

export interface FeaturePackageImport {
	readonly packageName: string;
	readonly importPath: string;
	readonly primaryExport?: string;
	readonly pluginExports: readonly string[];
	readonly editorExports: readonly string[];
	readonly adapterExports: readonly string[];
}

export interface FeatureManifestConflict {
	readonly featureId: string;
	readonly reason: string;
	readonly resolution: string;
}

export interface FeatureManifestFlags {
	readonly premium: boolean;
	readonly experimental: boolean;
	readonly browserTestTags: readonly string[];
}

export interface FeatureManifestBundleSize {
	readonly estimatedBytes: number;
	readonly source: string;
	readonly confidence: 'low' | 'medium' | 'high' | string;
}

export interface FeatureManifestLicense {
	readonly packageName: string;
	readonly license: string;
	readonly packageJsonPath: string;
	readonly policyPath: string;
}

export interface FeatureManifestDocumentation {
	readonly readmePath?: string;
	readonly specPaths: readonly string[];
}

export interface FeatureManifestEntry {
	readonly id: string;
	readonly displayName: string;
	readonly category: FeatureManifestCategory;
	readonly description: string;
	readonly packageName: string;
	readonly packageImport: FeaturePackageImport;
	readonly toolbarItems: readonly string[];
	readonly defaultConfig: Record<string, unknown>;
	readonly dependencies: readonly string[];
	readonly conflicts: readonly FeatureManifestConflict[];
	readonly flags: FeatureManifestFlags;
	readonly bundleSize: FeatureManifestBundleSize;
	readonly license: FeatureManifestLicense;
	readonly documentation: FeatureManifestDocumentation;
}

export type FeatureManifestRegistry = readonly FeatureManifestEntry[];

export type FeatureBundleSizeEstimate = FeatureManifestBundleSize;
export type FeatureConflict = FeatureManifestConflict;
export type FeatureLicenseMetadata = FeatureManifestLicense;
export type FeatureManifestJsonValue =
	| null
	| boolean
	| number
	| string
	| readonly FeatureManifestJsonValue[]
	| { readonly [key: string]: FeatureManifestJsonValue };
export type FeatureManifestJsonObject = Record<string, FeatureManifestJsonValue>;

export type BuilderFeatureCategory =
	| 'Core'
	| 'Inline'
	| 'Blocks'
	| 'Lists'
	| 'Tables'
	| 'Images'
	| 'Clipboard'
	| 'HTML & Markdown'
	| 'Productivity'
	| 'Page'
	| 'Media'
	| 'Collaboration'
	| 'Files'
	| 'Export/Import'
	| 'AI'
	| 'Ergonomics'
	| 'Technical Writing'
	| 'UI'
	| 'Adapters'
	| 'QA';

export type BuilderFeatureFlag = 'experimental' | 'premium' | 'server' | 'browser' | 'adapter' | 'qa';

export interface BuilderBrowserSupport {
	readonly evergreen: boolean;
	readonly requiresDom?: boolean;
	readonly notes?: readonly string[];
}

export interface BuilderFeatureManifest {
	readonly id: string;
	readonly displayName: string;
	readonly description: string;
	readonly category: BuilderFeatureCategory;
	readonly packageName: string;
	readonly importName?: string;
	readonly pluginName?: string;
	readonly toolbarItems?: readonly string[];
	readonly defaultConfig?: Record<string, unknown>;
	readonly dependencies?: readonly string[];
	readonly conflicts?: readonly string[];
	readonly cssImports?: readonly string[];
	readonly estimatedSizeKb: number;
	readonly license: 'MIT';
	readonly flags?: readonly BuilderFeatureFlag[];
	readonly testTags: readonly string[];
	readonly spec?: string;
	readonly docs?: string;
	readonly browserSupport?: BuilderBrowserSupport;
}

export interface BuilderPresetManifest {
	readonly id: string;
	readonly displayName: string;
	readonly description: string;
	readonly featureIds: readonly string[];
}

export interface BuilderEncodedState {
	readonly selected: readonly string[];
	readonly preset?: string;
}
