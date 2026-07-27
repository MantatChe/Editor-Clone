// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { Heading } from '@editor-clone/heading';
import { Style } from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;
	readonly view: { readonly editableView: { readonly element: HTMLElement } };

	constructor(locale: Editor['locale']) {
		this.componentFactory = new ComponentFactory(locale);
		const editable = document.createElement('div');
		editable.contentEditable = 'true';
		editable.tabIndex = 0;
		document.body.appendChild(editable);
		this.view = { editableView: { element: editable } };
	}
}

export class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new HeadlessEditorUI(this.locale);
	}

	override async destroy(): Promise<void> {
		this.ui.view.editableView.element.remove();
		await super.destroy();
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Heading, Style],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { Style, StyleEditing } from '../src/index.js';
