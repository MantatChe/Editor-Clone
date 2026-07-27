// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { AutoTextTransform } from '../src/index.js';

export class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, AutoTextTransform],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export async function flushAutoTextTransform(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));
}

export async function typeText(editor: TestEditor, text: string): Promise<void> {
	for (const char of text) {
		editor.model.change(writer => {
			const position = editor.model.selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			writer.insertText(char, {}, position.parent, position.offset);
			writer.setSelection(model.Position.fromParentAndOffset(position.parent, position.offset + char.length));
		}, { inputText: char });
		await flushAutoTextTransform();
	}
}

export function firstBlock(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

export function blockText(block: model.Element): string {
	let out = '';
	for (const child of block.getChildren()) {
		if (child instanceof model.Text) out += child.data;
	}
	return out;
}
