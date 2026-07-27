// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { view } from '@editor-clone/engine';
import { Paragraph, ParagraphEditing } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';

export class TypingTestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Typing],
	): Promise<TypingTestEditor> {
		const editor = new TypingTestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export function mountViewObservers(
	editor: Editor,
	domRoot: HTMLElement,
): {
	destroy: () => void;
} {
	const viewDoc = editor.editing.view;
	const domConverter = new view.DomConverter(viewDoc);
	const renderer = new view.Renderer(domConverter, viewDoc);
	viewDoc.attachRenderer(renderer);
	renderer.attachTo(domRoot);

	const observers = [
		new view.KeyObserver(viewDoc),
		new view.CompositionObserver(viewDoc, renderer),
		new view.InputObserver(viewDoc, domConverter),
	];

	for (const obs of observers) {
		viewDoc.addObserver(obs);
		obs.observe(domRoot);
	}

	editor.editing.forceRender();

	return {
		destroy: () => {
			for (const obs of observers) obs.destroy();
		},
	};
}

export { Paragraph, ParagraphEditing, Typing };
