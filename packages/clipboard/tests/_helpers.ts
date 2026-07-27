// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';

export class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor>,
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}
