// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { resolveEditorBuild } from '@editor-clone/builder-resolver';
import {
	BUILDER_PREVIEW_SAMPLE_DOCUMENTS,
	createBuilderPreviewPlan,
	createBuilderPreviewSandbox,
	type BuilderPreviewAdapter,
	type BuilderPreviewCreateRequest,
	type BuilderPreviewEditor,
} from '../src/index.js';
import { createClassicEditorPreviewAdapter } from '../src/classic-adapter.js';

describe('P23 builder preview samples', () => {
	it('ships every required sample document mode', () => {
		expect(BUILDER_PREVIEW_SAMPLE_DOCUMENTS.map(sample => sample.id)).toEqual([
			'minimal',
			'article',
			'email',
			'table-heavy',
			'image-heavy',
			'collaboration-mock',
			'technical-writing',
		]);
		for (const sample of BUILDER_PREVIEW_SAMPLE_DOCUMENTS) {
			expect(sample.html).toContain('<');
			expect(sample.requiredFeatureIds.length).toBeGreaterThan(0);
		}
	});

	it('preserves previous data only when the sample stays schema-compatible', () => {
		const article = resolveEditorBuild({
			selectedFeatureIds: ['paragraph', 'heading', 'basic-styles', 'link', 'block-quote', 'list'],
		});
		expect(article.ok).toBe(true);
		const preserved = createBuilderPreviewPlan({
			resolution: article,
			requestedSampleDocumentId: 'article',
			previousContent: { sampleDocumentId: 'article', html: '<h2>Edited</h2><p>Kept.</p>' },
		});
		expect(preserved.preservedContent).toBe(true);
		expect(preserved.initialData).toContain('Kept');

		const minimal = resolveEditorBuild({ selectedFeatureIds: ['paragraph'] });
		expect(minimal.ok).toBe(true);
		const migrated = createBuilderPreviewPlan({
			resolution: minimal,
			requestedSampleDocumentId: 'article',
			previousContent: { sampleDocumentId: 'article', html: '<h2>Edited</h2><p>Kept.</p>' },
		});
		expect(migrated.preservedContent).toBe(false);
		expect(migrated.sampleDocument.id).toBe('minimal');
		expect(migrated.warnings.join(' ')).toContain('needs');
	});
});

describe('P23 builder preview sandbox', () => {
	it('rebuilds without replacing the page and destroys the previous editor', async () => {
		const host = document.createElement('div');
		const adapter = createFakeAdapter();
		const sandbox = createBuilderPreviewSandbox(host, { adapter });

		const first = await sandbox.update({ selectedFeatureIds: ['paragraph'], sampleDocumentId: 'minimal' });
		expect(first.status).toBe('ready');
		expect(adapter.created).toHaveLength(1);
		expect(host.querySelector('.editor-builder-preview')).not.toBeNull();

		adapter.instances[0]!.data = '<p>User typed content.</p>';
		const second = await sandbox.update({ selectedFeatureIds: ['paragraph'], sampleDocumentId: 'minimal' });
		expect(second.status).toBe('ready');
		expect(second.preservedContent).toBe(true);
		expect(adapter.created[1]!.initialData).toContain('User typed content');
		expect(adapter.instances[0]!.destroyed).toBe(true);
	});

	it('renders resolver rejection and adapter failures inside the preview panel', async () => {
		const host = document.createElement('div');
		const adapter = createFakeAdapter({ fail: true });
		const sandbox = createBuilderPreviewSandbox(host, { adapter });

		const blocked = await sandbox.update({ selectedFeatureIds: ['missing-feature'] });
		expect(blocked.status).toBe('blocked');
		expect(host.textContent).toContain('Configuration rejected before preview');

		const failed = await sandbox.update({ selectedFeatureIds: ['paragraph'] });
		expect(failed.status).toBe('error');
		expect(failed.error).toContain('adapter boom');
		expect(host.textContent).toContain('builder shell is still running');
	});
});

describe('P23 Classic editor preview adapter', () => {
	it('creates and destroys a real minimal preview editor', async () => {
		const resolution = resolveEditorBuild({
			selectedFeatureIds: ['paragraph', 'typing', 'enter', 'undo', 'basic-styles'],
		});
		expect(resolution.ok).toBe(true);
		if (!resolution.ok) return;

		const host = document.createElement('div');
		const adapter = createClassicEditorPreviewAdapter();
		const editor = await adapter.create({
			host,
			config: resolution.config,
			initialData: '<p>Preview text.</p>',
			sampleDocument: BUILDER_PREVIEW_SAMPLE_DOCUMENTS[0]!,
		});

		expect(editor.getData()).toContain('Preview text');
		expect(host.querySelector('[data-editor-clone-editable="true"]')).not.toBeNull();
		await editor.destroy();
	});
});

interface FakeEditor extends BuilderPreviewEditor {
	data: string;
	destroyed: boolean;
}

function createFakeAdapter(options: { readonly fail?: boolean } = {}): BuilderPreviewAdapter & {
	readonly created: BuilderPreviewCreateRequest[];
	readonly instances: FakeEditor[];
} {
	const created: BuilderPreviewCreateRequest[] = [];
	const instances: FakeEditor[] = [];
	return {
		created,
		instances,
		analyze(config) {
			return {
				supportedFeatureIds: [...config.featureIds],
				unsupportedFeatureIds: [],
				warnings: [],
			};
		},
		async create(request) {
			if (options.fail) throw new Error('adapter boom');
			created.push(request);
			request.host.textContent = request.initialData;
			const editor: FakeEditor = {
				data: request.initialData,
				destroyed: false,
				getData() {
					return this.data;
				},
				destroy() {
					this.destroyed = true;
				},
			};
			instances.push(editor);
			return editor;
		},
	};
}
