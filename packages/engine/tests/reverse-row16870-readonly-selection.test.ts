// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '../src/model/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Editor } from '@editor-clone/core';

class ReadOnlySelectionEditor extends Editor {
	static async create(): Promise<ReadOnlySelectionEditor> {
		const editor = new ReadOnlySelectionEditor({ readOnly: true });
		await editor._bootstrap([Paragraph]);
		return editor;
	}
}

describe('issue corpus row 16870 / slate#824', () => {
	it('keeps model selection readable while the editor is read-only', async () => {
		const editor = await ReadOnlySelectionEditor.create();
		try {
			editor.setData('<p>selection</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 3)));

			expect(editor.isReadOnly).toBe(true);
			expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(3);
		} finally {
			await editor.destroy();
		}
	});
});
