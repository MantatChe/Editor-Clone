// SPDX-License-Identifier: MIT

import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { SelectAll } from '../src/index.js';

export class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [SelectAll],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		editor.model.schema.register('paragraph', { inheritAllFrom: '$block' });
		editor.conversion.for('upcast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		await editor._bootstrap(plugins);
		return editor;
	}
}

export { SelectAll, SelectAllCommand } from '../src/index.js';
