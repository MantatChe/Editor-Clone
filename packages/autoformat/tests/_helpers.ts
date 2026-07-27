// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Autoformat } from '../src/index.js';

export class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Autoformat],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export async function flushAutoformat(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));
}
