// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph } from '@editor-clone/paragraph';
import { Heading } from '@editor-clone/heading';
import { CodeBlock } from '@editor-clone/code-block';
import { LineHeight } from '../src/index.js';

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;

	constructor(locale: Editor['locale']) {
		this.componentFactory = new ComponentFactory(locale);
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
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Heading, CodeBlock, LineHeight],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { LineHeight, LineHeightEditing } from '../src/index.js';
