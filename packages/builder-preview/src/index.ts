// SPDX-License-Identifier: MIT

export { BUILDER_PREVIEW_SAMPLE_DOCUMENTS, getBuilderPreviewSampleDocument } from './sample-documents.js';
export {
	createBuilderPreviewPlan,
	createBuilderPreviewSandbox,
	type BuilderPreviewSandboxController,
	type BuilderPreviewPreviousContent,
	type CreateBuilderPreviewSandboxOptions,
	type PreviewPlanOptions,
} from './sandbox.js';
export type {
	BuilderPreviewAdapter,
	BuilderPreviewAdapterAnalysis,
	BuilderPreviewCreateRequest,
	BuilderPreviewEditorBuildConfig,
	BuilderPreviewEditor,
	BuilderPreviewPlan,
	BuilderPreviewSampleDocument,
	BuilderPreviewState,
	BuilderPreviewStatus,
	BuilderPreviewUpdateOptions,
} from './types.js';

import type { HeadlessEditor } from '@editor-clone/headless-editor';
import type { BuilderResolution } from '@editor-clone/builder-resolver';
import { resolveBuilderConfig } from '@editor-clone/builder-resolver';

export interface BuilderPreviewRebuildOptions {
	readonly selected?: readonly string[];
	readonly preset?: string;
	readonly sampleData?: string;
}

export interface BuilderPreviewSessionState {
	readonly generation: number;
	readonly data: string;
	readonly resolution: BuilderResolution;
	readonly migrationWarning?: string;
	readonly error?: unknown;
}

export class BuilderPreviewSession {
	private editor: HeadlessEditor | null = null;
	private generation = 0;
	private data: string;
	private state: BuilderPreviewSessionState | null = null;

	constructor(initialData = '<p>Builder preview</p>') {
		this.data = initialData;
	}

	get currentEditor(): HeadlessEditor | null {
		return this.editor;
	}

	get currentState(): BuilderPreviewSessionState | null {
		return this.state;
	}

	async rebuild(options: BuilderPreviewRebuildOptions = {}): Promise<BuilderPreviewSessionState> {
		const nextData = options.sampleData ?? this.readCurrentData();
		const resolution = resolveBuilderConfig(options.selected ?? [], { preset: options.preset });
		const previous = this.editor;
		this.editor = null;
		if (previous) await previous.destroy();
		this.generation += 1;

		if (!resolution.ok) {
			this.data = nextData;
			this.state = Object.freeze({
				generation: this.generation,
				data: this.data,
				resolution,
				migrationWarning: 'Preview was isolated because the selected feature set has resolver errors.',
			});
			return this.state;
		}

		try {
			const HeadlessEditorCtor = await loadHeadlessEditor();
			this.editor = HeadlessEditorCtor ? await HeadlessEditorCtor.create(nextData) : null;
			this.data = this.editor?.getData() ?? nextData;
			this.state = Object.freeze({ generation: this.generation, data: this.data, resolution });
			return this.state;
		} catch (error) {
			this.data = nextData;
			this.state = Object.freeze({
				generation: this.generation,
				data: this.data,
				resolution,
				migrationWarning: 'Preview rebuild failed and was isolated from the builder shell.',
				error,
			});
			return this.state;
		}
	}

	setData(data: string): void {
		this.data = data;
		if (this.editor) this.editor.setData(data);
	}

	getData(): string {
		return this.readCurrentData();
	}

	async destroy(): Promise<void> {
		const previous = this.editor;
		this.editor = null;
		if (previous) await previous.destroy();
	}

	private readCurrentData(): string {
		if (!this.editor) return this.data;
		this.data = this.editor.getData();
		return this.data;
	}
}

export async function createBuilderPreview(options: BuilderPreviewRebuildOptions = {}): Promise<BuilderPreviewSession> {
	const session = new BuilderPreviewSession(options.sampleData);
	await session.rebuild(options);
	return session;
}

async function loadHeadlessEditor(): Promise<typeof HeadlessEditor | null> {
	if (typeof window !== 'undefined') return null;
	const packageName = '@editor-clone/headless-editor';
	const mod = (await import(/* @vite-ignore */ packageName)) as {
		readonly HeadlessEditor?: typeof HeadlessEditor;
		readonly default?: typeof HeadlessEditor;
	};
	return mod.HeadlessEditor ?? mod.default ?? null;
}
