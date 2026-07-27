// SPDX-License-Identifier: MIT

import type { FeatureManifestCategory, FeatureManifestEntry } from '@editor-clone/builder-manifest';
import type {
	BuilderResolutionDiagnostic,
	BuilderResolvedConflict,
	EditorBuildResolution,
} from '@editor-clone/builder-resolver';

export type BuilderAnalysisStatus = 'ready' | 'blocked';
export type BuilderAnalysisWarningSeverity = 'info' | 'warning' | 'error';

export interface BuilderAnalysisOptions {
	readonly resolution: EditorBuildResolution;
	readonly selectedFeatureIds?: readonly string[];
	readonly targetBrowsers?: readonly string[];
	readonly generatedBy?: string;
	readonly registry?: readonly FeatureManifestEntry[];
}

export interface BuilderAnalysisCategorySummary {
	readonly category: FeatureManifestCategory;
	readonly featureCount: number;
	readonly featureIds: readonly string[];
}

export interface BuilderAnalysisBundleSizeItem {
	readonly featureId: string;
	readonly packageName: string;
	readonly estimatedBytes: number;
	readonly formattedBytes: string;
	readonly source: 'source-ts-bytes' | 'manual';
	readonly confidence: 'low' | 'medium' | 'high';
}

export interface BuilderAnalysisBundleSizeSummary {
	readonly estimatedBytes: number;
	readonly formattedBytes: string;
	readonly source: 'source-ts-bytes' | 'manual';
	readonly confidence: 'low' | 'medium' | 'high';
	readonly items: readonly BuilderAnalysisBundleSizeItem[];
}

export interface BuilderAnalysisDependencyEdge {
	readonly featureId: string;
	readonly dependsOnFeatureId: string;
}

export interface BuilderAnalysisDependencySummary {
	readonly packageNames: readonly string[];
	readonly packageCount: number;
	readonly featureDependencyEdges: readonly BuilderAnalysisDependencyEdge[];
	readonly featureDependencyCount: number;
}

export interface BuilderAnalysisLicensePackage {
	readonly packageName: string;
	readonly license: string;
	readonly packageJsonPath: string;
	readonly policyPath: string;
}

export interface BuilderAnalysisLicenseGroup {
	readonly license: string;
	readonly packageCount: number;
	readonly packageNames: readonly string[];
}

export interface BuilderAnalysisLicenseSummary {
	readonly packages: readonly BuilderAnalysisLicensePackage[];
	readonly groups: readonly BuilderAnalysisLicenseGroup[];
}

export interface BuilderAnalysisTestingSummary {
	readonly browserTestTags: readonly string[];
	readonly phaseTags: readonly string[];
	readonly categoryTags: readonly string[];
	readonly pluginFeatureIds: readonly string[];
	readonly runtimeFeatureIds: readonly string[];
	readonly featuresWithoutBrowserTags: readonly string[];
}

export interface BuilderAnalysisConflictPair {
	readonly featureId: string;
	readonly conflictingFeatureId: string;
	readonly reason: string;
	readonly resolution: string;
}

export interface BuilderAnalysisConflictSummary {
	readonly unresolved: readonly BuilderResolvedConflict[];
	readonly declaredForSelection: readonly BuilderAnalysisConflictPair[];
}

export interface BuilderAnalysisWarning {
	readonly severity: BuilderAnalysisWarningSeverity;
	readonly code: string;
	readonly message: string;
	readonly featureId?: string;
}

export interface BuilderAnalysisReport {
	readonly schemaVersion: 1;
	readonly generatedBy: string;
	readonly status: BuilderAnalysisStatus;
	readonly ok: boolean;
	readonly selectedFeatureIds: readonly string[];
	readonly featureCount: number;
	readonly packageCount: number;
	readonly targetBrowsers: readonly string[];
	readonly categoryBreakdown: readonly BuilderAnalysisCategorySummary[];
	readonly bundleSize: BuilderAnalysisBundleSizeSummary;
	readonly dependencies: BuilderAnalysisDependencySummary;
	readonly licenses: BuilderAnalysisLicenseSummary;
	readonly testing: BuilderAnalysisTestingSummary;
	readonly conflicts: BuilderAnalysisConflictSummary;
	readonly diagnostics: readonly BuilderResolutionDiagnostic[];
	readonly warnings: readonly BuilderAnalysisWarning[];
	readonly unsupportedBrowserWarnings: readonly BuilderAnalysisWarning[];
	readonly decisionTrace: readonly string[];
	readonly contentHash: string;
}
