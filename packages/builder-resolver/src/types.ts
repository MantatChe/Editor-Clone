// SPDX-License-Identifier: MIT

import type {
	FeatureBundleSizeEstimate,
	FeatureConflict,
	FeatureLicenseMetadata,
	FeatureManifestEntry,
	FeatureManifestJsonObject,
} from '@editor-clone/builder-manifest';

export interface FeatureConflictPreference {
	readonly keepFeatureId: string;
	readonly removeFeatureId: string;
	readonly note?: string;
}

export interface ResolveEditorBuildOptions {
	readonly selectedFeatureIds: readonly string[];
	readonly excludedFeatureIds?: readonly string[];
	readonly conflictPreferences?: readonly FeatureConflictPreference[];
	readonly registry?: readonly FeatureManifestEntry[];
}

export type BuilderResolutionDiagnosticSeverity = 'error' | 'warning';

export type BuilderResolutionDiagnosticCode =
	| 'unknown-feature'
	| 'duplicate-selection'
	| 'excluded-feature-selected'
	| 'dependency-excluded'
	| 'dependency-removed-by-conflict-preference'
	| 'unresolved-conflict'
	| 'invalid-conflict-preference'
	| 'stale-conflict-preference'
	| 'cycle-detected'
	| 'iteration-limit';

export interface BuilderResolutionDiagnostic {
	readonly severity: BuilderResolutionDiagnosticSeverity;
	readonly code: BuilderResolutionDiagnosticCode;
	readonly message: string;
	readonly featureId?: string;
	readonly relatedFeatureId?: string;
}

export interface BuilderConflictChoice {
	readonly keepFeatureId: string;
	readonly removeFeatureId: string;
	readonly label: string;
}

export interface BuilderResolvedConflict {
	readonly featureId: string;
	readonly conflictingFeatureId: string;
	readonly reason: string;
	readonly resolution: string;
	readonly choices: readonly BuilderConflictChoice[];
}

export interface ResolvedFeatureImport {
	readonly featureId: string;
	readonly packageName: string;
	readonly importPath: string;
	readonly primaryExport?: string;
	readonly pluginExports: readonly string[];
	readonly editorExports: readonly string[];
	readonly adapterExports: readonly string[];
}

export interface EditorBuildConfig {
	readonly featureIds: readonly string[];
	readonly packageNames: readonly string[];
	readonly packageImports: readonly ResolvedFeatureImport[];
	readonly pluginConstructors: readonly string[];
	readonly editorConstructors: readonly string[];
	readonly adapterConstructors: readonly string[];
	readonly toolbarItems: readonly string[];
	readonly defaultConfig: FeatureManifestJsonObject;
	readonly dependencies: Readonly<Record<string, readonly string[]>>;
	readonly conflicts: Readonly<Record<string, readonly FeatureConflict[]>>;
	readonly browserTestTags: readonly string[];
	readonly bundleSize: FeatureBundleSizeEstimate;
	readonly licenseMetadata: readonly FeatureLicenseMetadata[];
	readonly experimentalFeatureIds: readonly string[];
	readonly premiumFeatureIds: readonly string[];
}

export interface EditorBuildResolutionAccepted {
	readonly ok: true;
	readonly config: EditorBuildConfig;
	readonly diagnostics: readonly BuilderResolutionDiagnostic[];
	readonly conflicts: readonly BuilderResolvedConflict[];
	readonly decisionTrace: readonly string[];
}

export interface EditorBuildResolutionRejected {
	readonly ok: false;
	readonly diagnostics: readonly BuilderResolutionDiagnostic[];
	readonly conflicts: readonly BuilderResolvedConflict[];
	readonly decisionTrace: readonly string[];
}

export type EditorBuildResolution = EditorBuildResolutionAccepted | EditorBuildResolutionRejected;

export interface BuilderResolutionErrorDetails {
	readonly diagnostics: readonly BuilderResolutionDiagnostic[];
	readonly conflicts: readonly BuilderResolvedConflict[];
	readonly decisionTrace: readonly string[];
}

export type { FeatureBundleSizeEstimate, FeatureConflict, FeatureLicenseMetadata };
export type { FeaturePackageImport } from '@editor-clone/builder-manifest';
