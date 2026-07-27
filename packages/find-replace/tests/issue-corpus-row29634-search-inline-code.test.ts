// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { CodeEditing } from '../../basic-styles/src/index.js';
import { FindReplace, FindReplaceEditing } from '../src/index.js';

class InlineCodeTestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}, plugins: ReadonlyArray<PluginConstructor> = []): Promise<InlineCodeTestEditor> {
		const editor = new InlineCodeTestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('issue corpus row 29634 / tinymce#9425 search code-formatted text', () => {
	it('finds text inside inline code formatting', async () => {
		const editor = await InlineCodeTestEditor.create({}, [Paragraph, CodeEditing, FindReplace]);
		editor.setData('<p><code>needle</code> outside</p>');
		editor.execute('findReplace', { searchText: 'needle' });

		const editing = editor.plugins.get('FindReplaceEditing') as FindReplaceEditing;
		expect(editing.state.matchCount).toBe(1);
		await editor.destroy();
	});
});
