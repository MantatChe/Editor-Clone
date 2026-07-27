// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo, UndoEditing } from '../src/index.js';

export class UndoTestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Undo],
	): Promise<UndoTestEditor> {
		const editor = new UndoTestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { Paragraph, Undo, UndoEditing };
