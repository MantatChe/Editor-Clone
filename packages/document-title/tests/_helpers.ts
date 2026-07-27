// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph, ParagraphEditing } from '@editor-clone/paragraph';
import { Heading } from '@editor-clone/heading';
import { FullPageHtml } from '@editor-clone/full-page-html';
import { DocumentTitle, DocumentTitleEditing, DocumentTitleUI } from '../src/index.js';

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
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Heading, FullPageHtml, DocumentTitle],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { DocumentTitle, DocumentTitleEditing, DocumentTitleUI, FullPageHtml, Heading, Paragraph, ParagraphEditing };
