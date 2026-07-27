// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BlockQuote } from '@editor-clone/block-quote';
import { Table } from '@editor-clone/table';
import { SelectAll } from '../src/index.js';

class IntegrationEditor extends Editor {
	static async create(plugins: ReadonlyArray<PluginConstructor>, initialData: string): Promise<IntegrationEditor> {
		const editor = new IntegrationEditor({ initialData });
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('issue corpus row 8787 / reference-editor#7978', () => {
	it('selects block quote and table content through the whole-root command', async () => {
		const editor = await IntegrationEditor.create(
			[BlockQuote, Table, SelectAll],
			'<blockquote><p>blockquote</p><table><tr><td><p>Table</p></td></tr></table></blockquote>',
		);

		editor.execute('selectAll');
		const root = editor.model.getRoot('main')!;
		expect(editor.model.selection.containsEntireContent(root)).toBe(true);
		expect(editor.model.selection.getFirstRange()?.start.parent).toBe(root);
		expect(editor.model.selection.getFirstRange()?.end.parent).toBe(root);
		await editor.destroy();
	});
});
