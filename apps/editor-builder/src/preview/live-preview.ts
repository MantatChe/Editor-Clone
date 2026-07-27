// SPDX-License-Identifier: MIT

import {
	createBuilderPreviewSandbox,
	type BuilderPreviewAdapter,
	type BuilderPreviewCreateRequest,
	type BuilderPreviewEditor,
	type BuilderPreviewSandboxController,
} from '@editor-clone/builder-preview';
import type { BuilderShellSnapshot } from '@editor-clone/builder-ui';

const PRESET_SAMPLE: Readonly<Record<string, string>> = {
	minimal: 'minimal',
	classic: 'article',
	blog: 'article',
	email: 'email',
	docs: 'table-heavy',
	'technical-writing': 'technical-writing',
	collaboration: 'collaboration-mock',
	'media-heavy': 'image-heavy',
	'full-featured': 'article',
	'ai-assisted': 'article',
};

export function mountEditorBuilderPreview(container: HTMLElement): {
	readonly preview: BuilderPreviewSandboxController;
	onBuilderStateChange(snapshot: BuilderShellSnapshot): void;
} {
	const preview = createBuilderPreviewSandbox(container, {
		adapter: createLazyClassicPreviewAdapter(),
		sampleDocumentId: 'minimal',
	});
	let lastPresetId = 'minimal';

	return {
		preview,
		onBuilderStateChange(snapshot: BuilderShellSnapshot): void {
			const presetChanged = snapshot.state.activePresetId !== lastPresetId;
			lastPresetId = snapshot.state.activePresetId;
			void preview.update({
				resolution: snapshot.resolution,
				sampleDocumentId: presetChanged ? sampleForPreset(snapshot.state.activePresetId) : undefined,
				forceSampleReload: presetChanged,
			});
		},
	};
}

function createLazyClassicPreviewAdapter(): BuilderPreviewAdapter {
	let adapter: BuilderPreviewAdapter | null = null;
	let loading: Promise<BuilderPreviewAdapter> | null = null;
	const load = async (): Promise<BuilderPreviewAdapter> => {
		if (adapter) return adapter;
		loading ??= import('@editor-clone/builder-preview/classic').then(module =>
			module.createClassicEditorPreviewAdapter(),
		);
		adapter = await loading;
		return adapter;
	};
	return {
		analyze(config) {
			return (
				adapter?.analyze?.(config) ?? {
					supportedFeatureIds: [...config.featureIds],
					unsupportedFeatureIds: [],
					warnings: [],
				}
			);
		},
		async create(request: BuilderPreviewCreateRequest): Promise<BuilderPreviewEditor> {
			return (await load()).create(request);
		},
	};
}

function sampleForPreset(presetId: string): string {
	return PRESET_SAMPLE[presetId] ?? 'minimal';
}
