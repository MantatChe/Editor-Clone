// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { TodoList } from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;
	readonly view: {
		readonly element: HTMLElement;
		readonly editableView: { readonly element: HTMLElement };
	};

	constructor(locale: Editor['locale'], container: HTMLElement) {
		this.componentFactory = new ComponentFactory(locale);
		const editable = document.createElement('div');
		editable.setAttribute('contenteditable', 'true');
		editable.setAttribute('data-editor-clone-editable', 'true');
		container.appendChild(editable);
		this.view = { element: container, editableView: { element: editable } };
	}
}

export class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;
	readonly testContainer: HTMLElement;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.testContainer = document.createElement('section');
		document.body.appendChild(this.testContainer);
		this.ui = new HeadlessEditorUI(this.locale, this.testContainer);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, List, TodoList],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}

	override async destroy(): Promise<void> {
		await super.destroy();
		this.testContainer.remove();
	}
}

export { TodoList } from '../src/index.js';
