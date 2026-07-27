// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { ComponentFactory } from '@editor-clone/ui';
import type { EditorUIHost } from '@editor-clone/paragraph';
import { Paragraph, ParagraphEditing } from '@editor-clone/paragraph';
import {
	Bold,
	BoldEditing,
	CodeEditing,
	ItalicEditing,
	StrikethroughEditing,
	UnderlineEditing,
} from '@editor-clone/basic-styles';
import {
	Font,
	FontBackgroundColorEditing,
	FontColorEditing,
	FontEditing,
	FontFamily,
	FontFamilyEditing,
	FontFamilyUI,
	FontSize,
	FontSizeEditing,
	FontSizeUI,
} from '../src/index.js';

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
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Bold, Font],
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
	ItalicEditing,
	StrikethroughEditing,
	UnderlineEditing,
	Font,
	FontBackgroundColorEditing,
	FontColorEditing,
	FontEditing,
	FontFamily,
	FontFamilyEditing,
	FontFamilyUI,
	FontSize,
	FontSizeEditing,
	FontSizeUI,
};
