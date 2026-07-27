// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { HardBreak } from '../src/index.js';

export class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, HardBreak],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { HardBreak } from '../src/index.js';
