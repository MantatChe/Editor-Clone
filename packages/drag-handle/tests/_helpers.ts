// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { CodeBlock } from '@editor-clone/code-block';
import { DragHandle } from '../src/index.js';
import { Heading } from '@editor-clone/heading';
import { Image } from '@editor-clone/image';
import { List } from '@editor-clone/list';
import { MediaEmbed } from '@editor-clone/media-embed';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';

export class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [
			Paragraph,
			Heading,
			List,
			Table,
			Image,
			MediaEmbed,
			CodeBlock,
			DragHandle,
		],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}
