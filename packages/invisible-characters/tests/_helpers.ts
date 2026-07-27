// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { InvisibleCharacters } from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;
	readonly view: { readonly editableView: { readonly element: HTMLElement } };

	constructor(locale: Editor['locale']) {
		this.componentFactory = new ComponentFactory(locale);
		this.view = { editableView: { element: document.createElement('div') } };
		this.view.editableView.element.setAttribute('contenteditable', 'true');
	}
}

export class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new HeadlessEditorUI(this.locale);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, InvisibleCharacters],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}
