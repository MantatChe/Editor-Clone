// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { HorizontalLine } from '@editor-clone/horizontal-line';
import { Image } from '@editor-clone/image';
import { MediaEmbed } from '@editor-clone/media-embed';
import { PageBreak } from '@editor-clone/page-break';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { GapCursor } from '../src/index.js';

export class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [
			Paragraph,
			Table,
			HorizontalLine,
			Image,
			MediaEmbed,
			PageBreak,
			GapCursor,
		],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { GapCursor } from '../src/index.js';
