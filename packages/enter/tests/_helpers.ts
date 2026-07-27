// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Enter } from '../src/index.js';

export class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Enter],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { Enter, enterBlock } from '../src/index.js';
