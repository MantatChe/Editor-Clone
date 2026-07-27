// SPDX-License-Identifier: MIT

import type { PluginConstructor } from '@editor-clone/core';
import { HeadlessEditor, HEADLESS_EDITOR_DEFAULT_PLUGINS, type HeadlessEditorConfig } from '@editor-clone/headless-editor';

export interface StaticRenderOptions {
	readonly plugins?: ReadonlyArray<PluginConstructor>;
	readonly editorConfig?: Omit<HeadlessEditorConfig, 'initialData' | 'plugins' | 'editableElement'>;
	readonly onEditorCreated?: (editor: HeadlessEditor) => void;
}

export interface StaticRenderableEditor {
	getData(): string;
}

/** Render an existing editor-like object through its public data API. */
export function renderEditorHtml(editor: StaticRenderableEditor): string {
	return editor.getData();
}

/**
 * One-shot static HTML rendering through a detached headless runtime.
 *
 * No editable element is mounted and no toolbar/UI is constructed. This keeps
 * server/static rendering deterministic while reusing the same schema,
 * conversion, and data pipeline as the editor runtime.
 */
export async function renderHtml(data: string, options: StaticRenderOptions = {}): Promise<string> {
	const editor = await HeadlessEditor.create({
		...(options.editorConfig ?? {}),
		initialData: data,
		plugins: options.plugins ?? HEADLESS_EDITOR_DEFAULT_PLUGINS,
	});
	options.onEditorCreated?.(editor);
	try {
		return editor.getData();
	} finally {
		await editor.destroy();
	}
}
