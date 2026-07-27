// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { view } from '@editor-clone/engine';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { MediaEmbed } from '@editor-clone/media-embed';
import { Undo } from '@editor-clone/undo';
import { MediaEmbedResize } from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;
	readonly view: { readonly editableView: { element: HTMLElement | null } };

	constructor(locale: Editor['locale'], editableElement: HTMLElement | null = null) {
		this.componentFactory = new ComponentFactory(locale);
		this.view = { editableView: { element: editableElement } };
	}

	setEditableElement(element: HTMLElement): void {
		(this.view.editableView as { element: HTMLElement }).element = element;
	}
}

export class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;

	constructor(config: EditorCreateConfig = {}, editableElement: HTMLElement | null = null) {
		super(config);
		this.ui = new HeadlessEditorUI(this.locale, editableElement);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, MediaEmbed, MediaEmbedResize, Undo],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export class MountedTestEditor extends TestEditor {
	readonly editableElement: HTMLDivElement;
	private _renderer: view.Renderer | null = null;

	private constructor(config: EditorCreateConfig = {}) {
		const editableElement = document.createElement('div');
		document.body.appendChild(editableElement);
		super(config, editableElement);
		this.editableElement = editableElement;
	}

	static override async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, MediaEmbed, MediaEmbedResize, Undo],
	): Promise<MountedTestEditor> {
		const editor = new MountedTestEditor(config);
		await editor._bootstrap(plugins);
		const domConverter = new view.DomConverter(editor.editing.view);
		const renderer = new view.Renderer(domConverter, editor.editing.view);
		editor._renderer = renderer;
		editor.editing.view.attachRenderer(renderer);
		renderer.attachTo(editor.editableElement);
		editor.editing.forceRender();
		return editor;
	}

	override async destroy(): Promise<void> {
		this._renderer = null;
		this.editableElement.remove();
		await super.destroy();
	}
}

export async function flushCommandRefresh(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(resolve));
}
