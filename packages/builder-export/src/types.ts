// SPDX-License-Identifier: MIT

import type { BuilderResolutionDiagnostic, EditorBuildResolution } from '@editor-clone/builder-resolver';

export type BuilderExportArtifactKind = 'manifest' | 'module' | 'package' | 'readme';
export type BuilderExportLanguage = 'json' | 'typescript' | 'markdown';

export interface BuilderExportOptions {
	readonly resolution: EditorBuildResolution;
	readonly packageName?: string;
	readonly editorClassName?: string;
	readonly includeDecisionTrace?: boolean;
	readonly generatedBy?: string;
	readonly presetId?: string;
	readonly query?: string;
}

export interface BuilderExportArtifact {
	readonly kind: BuilderExportArtifactKind;
	readonly filename: string;
	readonly language: BuilderExportLanguage;
	readonly content: string;
	readonly bytes: number;
	readonly contentHash: string;
}

export interface BuilderExportBundle {
	readonly ok: boolean;
	readonly packageName: string;
	readonly editorClassName: string;
	readonly selectedFeatureIds: readonly string[];
	readonly packageNames: readonly string[];
	readonly toolbarItems: readonly string[];
	readonly diagnostics: readonly BuilderResolutionDiagnostic[];
	readonly warnings: readonly string[];
	readonly artifacts: readonly BuilderExportArtifact[];
	readonly contentHash: string;
	readonly blockedReason?: string;
}
