// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo } from '../../undo/src/index.js';
import { BlockQuote, TestEditor } from './_helpers.js';

describe('issue corpus global row 7399 / reference-editor#5966', () => {
	it('keeps both paragraphs in the block quote through undo and redo', async () => {
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, Undo]);
		try {
			editor.setData('<p>First</p><p>Second</p>');
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));
			editor.execute('blockQuote');
			expect(editor.getData()).toBe('<blockquote><p>First</p><p>Second</p></blockquote>');

			editor.execute('undo');
			expect(editor.getData()).toBe('<p>First</p><p>Second</p>');
			editor.execute('redo');
			expect(editor.getData()).toBe('<blockquote><p>First</p><p>Second</p></blockquote>');
		} finally {
			await editor.destroy();
		}
	});
});
