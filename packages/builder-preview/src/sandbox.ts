// SPDX-License-Identifier: MIT

import { FEATURE_MANIFEST_REGISTRY, type FeatureManifestEntry } from '@editor-clone/builder-manifest';
import { resolveEditorBuild, type EditorBuildResolution } from '@editor-clone/builder-resolver';
import { BUILDER_PREVIEW_SAMPLE_DOCUMENTS, getBuilderPreviewSampleDocument } from './sample-documents.js';
import { BUILDER_PREVIEW_STYLES } from './styles.js';
import type {
	BuilderPreviewAdapter,
	BuilderPreviewPlan,
	BuilderPreviewSampleDocument,
	BuilderPreviewState,
	BuilderPreviewUpdateOptions,
	BuilderPreviewEditor,
} from './types.js';

export interface CreateBuilderPreviewSandboxOptions {
	readonly adapter: BuilderPreviewAdapter;
	readonly sampleDocumentId?: string;
	readonly sampleDocuments?: readonly BuilderPreviewSampleDocument[];
	readonly registry?: readonly FeatureManifestEntry[];
	onStateChange?: (state: BuilderPreviewState) => void;
}

export interface BuilderPreviewSandboxController {
	readonly root: HTMLElement;
	getState(): BuilderPreviewState;
	update(options: BuilderPreviewUpdateOptions): Promise<BuilderPreviewState>;
	setSampleDocument(sampleDocumentId: string): Promise<BuilderPreviewState>;
	destroy(): Promise<void>;
}

export interface BuilderPreviewPreviousContent {
	readonly sampleDocumentId: string;
	readonly html: string;
}

export interface PreviewPlanOptions {
	readonly resolution: EditorBuildResolution;
	readonly requestedSampleDocumentId: string;
	readonly sampleDocuments?: readonly BuilderPreviewSampleDocument[];
	readonly previousContent?: BuilderPreviewPreviousContent;
	readonly forceSampleReload?: boolean;
}

export function createBuilderPreviewPlan(options: PreviewPlanOptions): BuilderPreviewPlan {
	const samples = options.sampleDocuments ?? BUILDER_PREVIEW_SAMPLE_DOCUMENTS;
	const requested = findSample(samples, options.requestedSampleDocumentId) ?? samples[0];
	if (!requested) throw new Error('Builder preview requires at least one sample document.');

	const warnings: string[] = [];
	if (!findSample(samples, options.requestedSampleDocumentId)) {
		warnings.push(`Unknown sample document "${options.requestedSampleDocumentId}"; loaded ${requested.name}.`);
	}

	if (!options.resolution.ok) {
		return {
			sampleDocument: requested,
			initialData: requested.html,
			preservedContent: false,
			warnings,
		};
	}

	const selected = new Set(options.resolution.config.featureIds);
	const previous = options.previousContent;
	if (
		previous &&
		!options.forceSampleReload &&
		previous.sampleDocumentId === requested.id &&
		isSampleCompatible(requested, selected)
	) {
		return {
			sampleDocument: requested,
			initialData: previous.html,
			preservedContent: true,
			warnings,
		};
	}

	if (isSampleCompatible(requested, selected)) {
		return {
			sampleDocument: requested,
			initialData: requested.html,
			preservedContent: false,
			warnings,
		};
	}

	const fallback = chooseCompatibleSample(samples, selected) ?? requested;
	warnings.push(
		`Sample "${requested.name}" needs ${missingFeatures(requested, selected).join(', ')}; loaded ${fallback.name} instead.`,
	);
	return {
		sampleDocument: fallback,
		initialData: fallback.html,
		preservedContent: false,
		warnings,
	};
}

export function createBuilderPreviewSandbox(
	container: HTMLElement,
	options: CreateBuilderPreviewSandboxOptions,
): BuilderPreviewSandboxController {
	return new BuilderPreviewSandbox(container, options);
}

class BuilderPreviewSandbox implements BuilderPreviewSandboxController {
	readonly root: HTMLElement;

	private readonly _adapter: BuilderPreviewAdapter;
	private readonly _samples: readonly BuilderPreviewSampleDocument[];
	private readonly _registry: readonly FeatureManifestEntry[];
	private readonly _onStateChange?: (state: BuilderPreviewState) => void;
	private readonly _stage: HTMLElement;
	private readonly _sampleSelect: HTMLSelectElement;
	private _editor: BuilderPreviewEditor | null = null;
	private _resolution: EditorBuildResolution | null = null;
	private _sampleDocumentId: string;
	private _activeSampleDocumentId: string;
	private _revision = 0;
	private _state: BuilderPreviewState;

	constructor(container: HTMLElement, options: CreateBuilderPreviewSandboxOptions) {
		this._adapter = options.adapter;
		this._samples = options.sampleDocuments ?? BUILDER_PREVIEW_SAMPLE_DOCUMENTS;
		this._registry = options.registry ?? FEATURE_MANIFEST_REGISTRY;
		this._onStateChange = options.onStateChange;
		this._sampleDocumentId = options.sampleDocumentId ?? this._samples[0]?.id ?? 'minimal';
		this._activeSampleDocumentId = this._sampleDocumentId;
		this.root = container.ownerDocument.createElement('section');
		this.root.className = 'editor-builder-preview';
		this._stage = container.ownerDocument.createElement('div');
		this._stage.className = 'editor-builder-preview__stage';
		this._sampleSelect = this._createSampleSelect(container.ownerDocument);
		this._state = this._createState('idle', [], [], [], false);
		installStyles(container.ownerDocument);
		this._render('Select features to start the live preview.', []);
		container.replaceChildren(this.root);
	}

	getState(): BuilderPreviewState {
		return this._state;
	}

	async setSampleDocument(sampleDocumentId: string): Promise<BuilderPreviewState> {
		this._sampleDocumentId = sampleDocumentId;
		return this.update({ resolution: this._resolution ?? undefined, sampleDocumentId, forceSampleReload: true });
	}

	async update(options: BuilderPreviewUpdateOptions): Promise<BuilderPreviewState> {
		const revision = ++this._revision;
		const resolution =
			options.resolution ??
			resolveEditorBuild({
				selectedFeatureIds: options.selectedFeatureIds ?? [],
				registry: options.registry ?? this._registry,
			});
		this._resolution = resolution;
		if (options.sampleDocumentId) this._sampleDocumentId = options.sampleDocumentId;

		const previousContent = this._editor
			? { sampleDocumentId: this._activeSampleDocumentId, html: this._editor.getData() }
			: undefined;
		await this._destroyEditor();

		const plan = createBuilderPreviewPlan({
			resolution,
			requestedSampleDocumentId: this._sampleDocumentId,
			sampleDocuments: this._samples,
			previousContent,
			forceSampleReload: options.forceSampleReload,
		});
		this._activeSampleDocumentId = plan.sampleDocument.id;
		this._sampleDocumentId = plan.sampleDocument.id;
		this._sampleSelect.value = plan.sampleDocument.id;

		if (!resolution.ok) {
			const warnings = [
				...plan.warnings,
				...resolution.diagnostics.filter(item => item.severity === 'error').map(item => item.message),
			];
			this._state = this._createState('blocked', [], warnings, [], false, revision);
			this._render('Configuration rejected before preview.', warnings, 'blocked');
			return this._emit();
		}

		const analysis = this._adapter.analyze?.(resolution.config);
		const warnings = [...plan.warnings, ...(analysis?.warnings ?? [])];
		const unsupportedFeatureIds = analysis?.unsupportedFeatureIds ?? [];
		this._state = this._createState(
			'rendering',
			resolution.config.featureIds,
			warnings,
			unsupportedFeatureIds,
			plan.preservedContent,
			revision,
		);
		this._render('Rebuilding live preview…', warnings, warnings.length ? 'warning' : undefined);
		this._stage.replaceChildren(this._placeholder('Loading preview…'));

		try {
			const editorHost = this.root.ownerDocument.createElement('div');
			editorHost.className = 'editor-builder-preview__editor-host';
			this._stage.replaceChildren(editorHost);
			const editor = await this._adapter.create({
				host: editorHost,
				config: resolution.config,
				initialData: plan.initialData,
				sampleDocument: plan.sampleDocument,
			});
			if (revision !== this._revision) {
				await editor.destroy();
				return this._state;
			}
			this._editor = editor;
			this._state = this._createState(
				warnings.length ? 'warning' : 'ready',
				resolution.config.featureIds,
				warnings,
				unsupportedFeatureIds,
				plan.preservedContent,
				revision,
			);
			this._render(
				plan.preservedContent ? 'Preview rebuilt and content preserved.' : 'Preview rebuilt.',
				warnings,
				warnings.length ? 'warning' : undefined,
			);
		} catch (error) {
			if (revision !== this._revision) return this._state;
			const message = error instanceof Error ? error.message : String(error);
			this._state = this._createState(
				'error',
				resolution.config.featureIds,
				warnings,
				unsupportedFeatureIds,
				false,
				revision,
				message,
			);
			this._render('Preview failed in isolation.', [...warnings, message], 'error');
			this._stage.replaceChildren(
				this._placeholder('The builder shell is still running. Adjust the feature selection and retry.'),
			);
		}
		return this._emit();
	}

	async destroy(): Promise<void> {
		this._revision += 1;
		await this._destroyEditor();
		this.root.remove();
	}

	private _createSampleSelect(document: Document): HTMLSelectElement {
		const select = document.createElement('select');
		select.id = 'editor-builder-preview-sample';
		for (const sample of this._samples) {
			const option = document.createElement('option');
			option.value = sample.id;
			option.textContent = sample.name;
			option.selected = sample.id === this._sampleDocumentId;
			select.append(option);
		}
		select.addEventListener('change', () => {
			void this.setSampleDocument(select.value);
		});
		return select;
	}

	private _render(message: string, warnings: readonly string[], statusClass?: 'warning' | 'blocked' | 'error'): void {
		const document = this.root.ownerDocument;
		const header = document.createElement('header');
		header.className = 'editor-builder-preview__header';
		const copy = document.createElement('div');
		const title = document.createElement('h2');
		title.className = 'editor-builder-preview__title';
		title.textContent = 'Live preview';
		const subtitle = document.createElement('p');
		subtitle.className = 'editor-builder-preview__subtitle';
		subtitle.textContent = 'Rebuilds from the resolved feature set without reloading the page.';
		copy.append(title, subtitle);

		const field = document.createElement('div');
		field.className = 'editor-builder-preview__field';
		const label = document.createElement('label');
		label.setAttribute('for', 'editor-builder-preview-sample');
		label.textContent = 'Sample document';
		field.append(label, this._sampleSelect);
		header.append(copy, field);

		const status = document.createElement('div');
		status.className = `editor-builder-preview__status${statusClass ? ` is-${statusClass}` : ''}`;
		status.textContent = message;

		const warningsList = document.createElement('ul');
		warningsList.className = 'editor-builder-preview__warnings';
		for (const warning of warnings) {
			const item = document.createElement('li');
			item.textContent = warning;
			warningsList.append(item);
		}

		this.root.replaceChildren(header, status, ...(warnings.length ? [warningsList] : []), this._stage);
	}

	private _placeholder(message: string): HTMLElement {
		const item = this.root.ownerDocument.createElement('div');
		item.className = 'editor-builder-preview__placeholder';
		item.textContent = message;
		return item;
	}

	private _createState(
		status: BuilderPreviewState['status'],
		selectedFeatureIds: readonly string[],
		warnings: readonly string[],
		unsupportedFeatureIds: readonly string[],
		preservedContent: boolean,
		revision = this._revision,
		error?: string,
	): BuilderPreviewState {
		return {
			revision,
			status,
			selectedFeatureIds: [...selectedFeatureIds],
			sampleDocumentId: this._activeSampleDocumentId,
			preservedContent,
			warnings: [...warnings],
			unsupportedFeatureIds: [...unsupportedFeatureIds],
			...(error ? { error } : {}),
		};
	}

	private _emit(): BuilderPreviewState {
		this._onStateChange?.(this._state);
		return this._state;
	}

	private async _destroyEditor(): Promise<void> {
		const editor = this._editor;
		this._editor = null;
		await editor?.destroy();
	}
}

function findSample(
	samples: readonly BuilderPreviewSampleDocument[],
	sampleDocumentId: string,
): BuilderPreviewSampleDocument | undefined {
	return samples.find(sample => sample.id === sampleDocumentId) ?? getBuilderPreviewSampleDocument(sampleDocumentId);
}

function chooseCompatibleSample(
	samples: readonly BuilderPreviewSampleDocument[],
	selected: ReadonlySet<string>,
): BuilderPreviewSampleDocument | undefined {
	return findSample(samples, 'minimal') && isSampleCompatible(findSample(samples, 'minimal')!, selected)
		? findSample(samples, 'minimal')
		: samples.find(sample => isSampleCompatible(sample, selected));
}

function isSampleCompatible(sample: BuilderPreviewSampleDocument, selected: ReadonlySet<string>): boolean {
	return sample.requiredFeatureIds.every(featureId => selected.has(featureId));
}

function missingFeatures(sample: BuilderPreviewSampleDocument, selected: ReadonlySet<string>): readonly string[] {
	return sample.requiredFeatureIds.filter(featureId => !selected.has(featureId));
}

function installStyles(document: Document): void {
	if (document.getElementById('editor-builder-preview-styles')) return;
	const style = document.createElement('style');
	style.id = 'editor-builder-preview-styles';
	style.textContent = BUILDER_PREVIEW_STYLES;
	document.head.append(style);
}
