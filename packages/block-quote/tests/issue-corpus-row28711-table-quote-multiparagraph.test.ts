// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { BlockQuote } from '../src/index.js';
import { Enter } from '@editor-clone/enter';
import { Typing, TypingTestEditor } from '../../typing/tests/_helpers.js';

describe('issue corpus row 28711 / tinymce#7059', () => {
	it('keeps multiple paragraphs inside one quote created in a table cell', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, Table, BlockQuote, Enter, Typing]);
		editor.setData('<table><tr><td><p></p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = (table.getChild(0) as model.Element).getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute('blockQuote');
		const quote = cell.getChild(0) as model.Element;
		editor.model.change(writer => writer.insertText('A', quote.getChild(0) as model.Element, 0));
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(quote.getChild(0) as model.Element, 'end')));
		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
		editor.model.change(writer => writer.insertText('B', quote.getChild(1) as model.Element, 0));
		expect(editor.getData()).toBe('<table><tr><td><blockquote><p>A</p><p>B</p></blockquote></td></tr></table>');
		await editor.destroy();
	});
});
