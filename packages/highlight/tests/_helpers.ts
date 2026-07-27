// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph, ParagraphEditing } from '@editor-clone/paragraph';
import { Bold, BoldEditing, CodeEditing, StrikethroughEditing, UnderlineEditing } from '@editor-clone/basic-styles';
import { ColorEditing } from '@editor-clone/color';
import { Highlight, HighlightEditing, HighlightUI } from '../src/index.js';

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
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Bold, Highlight],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export {
	Paragraph,
	ParagraphEditing,
	Bold,
	BoldEditing,
	CodeEditing,
	StrikethroughEditing,
	UnderlineEditing,
	ColorEditing,
	Highlight,
	HighlightEditing,
	HighlightUI,
};
