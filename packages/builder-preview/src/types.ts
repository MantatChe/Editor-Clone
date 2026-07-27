// SPDX-License-Identifier: MIT

import type { FeatureManifestEntry } from '@editor-clone/builder-manifest';
import type { EditorBuildResolution } from '@editor-clone/builder-resolver';

export type BuilderPreviewEditorBuildConfig = Extract<EditorBuildResolution, { readonly ok: true }>['config'];

type EditorBuildConfig = BuilderPreviewEditorBuildConfig;

export type BuilderPreviewStatus = 'idle' | 'rendering' | 'ready' | 'warning' | 'blocked' | 'error';

export interface BuilderPreviewSampleDocument {
	readonly id: string;
	readonly name: string;
	readonly description: string;
	readonly html: string;
	readonly requiredFeatureIds: readonly string[];
}

export interface BuilderPreviewEditor {
	getData(): string;
	destroy(): void | Promise<void>;
}

export interface BuilderPreviewCreateRequest {
	readonly host: HTMLElement;
	readonly config: EditorBuildConfig;
	readonly initialData: string;
	readonly sampleDocument: BuilderPreviewSampleDocument;
}

export interface BuilderPreviewAdapterAnalysis {
	readonly supportedFeatureIds: readonly string[];
	readonly unsupportedFeatureIds: readonly string[];
	readonly warnings: readonly string[];
}

export interface BuilderPreviewAdapter {
	create(request: BuilderPreviewCreateRequest): Promise<BuilderPreviewEditor>;
	analyze?(config: EditorBuildConfig): BuilderPreviewAdapterAnalysis;
}

export interface BuilderPreviewUpdateOptions {
	readonly selectedFeatureIds?: readonly string[];
	readonly resolution?: EditorBuildResolution;
	readonly sampleDocumentId?: string;
	readonly forceSampleReload?: boolean;
	readonly registry?: readonly FeatureManifestEntry[];
}

export interface BuilderPreviewState {
	readonly revision: number;
	readonly status: BuilderPreviewStatus;
	readonly selectedFeatureIds: readonly string[];
	readonly sampleDocumentId: string;
	readonly preservedContent: boolean;
	readonly warnings: readonly string[];
	readonly unsupportedFeatureIds: readonly string[];
	readonly error?: string;
}

export interface BuilderPreviewPlan {
	readonly sampleDocument: BuilderPreviewSampleDocument;
	readonly initialData: string;
	readonly preservedContent: boolean;
	readonly warnings: readonly string[];
}
