// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { Image } from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;
	readonly view: {
		readonly editableView: { readonly element: HTMLElement };
	};

	constructor(locale: Editor['locale']) {
		this.componentFactory = new ComponentFactory(locale);
		const editable = document.createElement('div');
		editable.setAttribute('contenteditable', 'true');
		editable.setAttribute('data-editor-clone-editable', 'true');
		document.body.appendChild(editable);
		this.view = { editableView: { element: editable } };
	}
}

export class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;

	static readonly builtinPlugins: ReadonlyArray<PluginConstructor> = [Paragraph, Image];

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new HeadlessEditorUI(this.locale);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = TestEditor.builtinPlugins,
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}

	override async destroy(): Promise<void> {
		this.ui.view.editableView.element.remove();
		await super.destroy();
	}
}

export async function flushCommandRefresh(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(resolve));
}
