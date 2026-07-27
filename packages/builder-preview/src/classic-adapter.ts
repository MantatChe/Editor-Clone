// SPDX-License-Identifier: MIT

import { ClassicEditor, CLASSIC_EDITOR_PLUGINS, type ClassicEditorConfig } from '@editor-clone/classic-editor';
import type { ToolbarItem } from '@editor-clone/ui';
import type { BuilderPreviewAdapter, BuilderPreviewAdapterAnalysis, BuilderPreviewCreateRequest } from './types.js';

type PluginConstructor = NonNullable<ClassicEditorConfig['plugins']>[number];

export interface ClassicEditorPreviewAdapterOptions {
	readonly extraPlugins?: readonly PluginConstructor[];
}

export function createClassicEditorPreviewAdapter(
	options: ClassicEditorPreviewAdapterOptions = {},
): BuilderPreviewAdapter {
	const pluginByName = new Map<string, PluginConstructor>();
	for (const plugin of [...CLASSIC_EDITOR_PLUGINS, ...(options.extraPlugins ?? [])]) {
		pluginByName.set(plugin.pluginName, plugin);
	}

	return {
		analyze(config): BuilderPreviewAdapterAnalysis {
			return analyzeClassicEditorPreviewSupport(config.packageImports, pluginByName);
		},
		async create(request: BuilderPreviewCreateRequest) {
			const plugins = pluginsForConfig(request.config.pluginConstructors, pluginByName);
			const source = request.host.ownerDocument.createElement('div');
			source.innerHTML = request.initialData;
			request.host.replaceChildren(source);
			const editor = await ClassicEditor.create(source, {
				initialData: request.initialData,
				plugins,
				toolbar: { items: [] },
				ariaLabel: `Builder preview: ${request.sampleDocument.name}`,
			});
			installToolbarItems(editor, request.config.toolbarItems);
			return {
				getData: () => editor.getData(),
				destroy: () => editor.destroy(),
			};
		},
	};
}

function pluginsForConfig(
	qualifiedPluginConstructors: readonly string[],
	pluginByName: ReadonlyMap<string, PluginConstructor>,
): readonly PluginConstructor[] {
	const plugins: PluginConstructor[] = [];
	const seen = new Set<string>();
	for (const qualifiedName of qualifiedPluginConstructors) {
		const pluginName = qualifiedName.slice(qualifiedName.lastIndexOf(':') + 1);
		const plugin = pluginByName.get(pluginName);
		if (!plugin || seen.has(plugin.pluginName)) continue;
		plugins.push(plugin);
		seen.add(plugin.pluginName);
	}
	return plugins;
}

function installToolbarItems(editor: ClassicEditor, toolbarItems: readonly string[]): void {
	const items: ToolbarItem[] = [];
	for (const toolbarItem of toolbarItems) {
		if (toolbarItem === '|' || toolbarItem === '-') {
			if (items.length > 0 && items[items.length - 1] !== toolbarItem) items.push(toolbarItem);
			continue;
		}
		if (!editor.ui.componentFactory.has(toolbarItem)) continue;
		items.push(editor.ui.componentFactory.create(toolbarItem));
	}
	while (items[items.length - 1] === '|' || items[items.length - 1] === '-') items.pop();
	editor.ui.view.setToolbarItems(items);
}

function analyzeClassicEditorPreviewSupport(
	packageImports: BuilderPreviewCreateRequest['config']['packageImports'],
	pluginByName: ReadonlyMap<string, PluginConstructor>,
): BuilderPreviewAdapterAnalysis {
	const supportedFeatureIds: string[] = [];
	const unsupportedFeatureIds: string[] = [];
	for (const packageImport of packageImports) {
		if (packageImport.pluginExports.length === 0) {
			supportedFeatureIds.push(packageImport.featureId);
			continue;
		}
		if (packageImport.pluginExports.some(pluginName => pluginByName.has(pluginName))) {
			supportedFeatureIds.push(packageImport.featureId);
		} else {
			unsupportedFeatureIds.push(packageImport.featureId);
		}
	}
	return {
		supportedFeatureIds,
		unsupportedFeatureIds,
		warnings:
			unsupportedFeatureIds.length > 0
				? [
						`Classic preview does not mount ${unsupportedFeatureIds.length} selected feature(s) yet: ${unsupportedFeatureIds.join(', ')}. The resolver configuration is preserved for export.`,
					]
				: [],
	};
}
