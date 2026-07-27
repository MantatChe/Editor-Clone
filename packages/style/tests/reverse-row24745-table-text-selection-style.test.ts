// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { Style, TestEditor } from './_helpers.js';

function child(parent: model.Element | model.DocumentFragment, index: number): model.Element {
	return parent.getChild(index) as model.Element;
}

function firstCellParagraph(table: model.Element): model.Element {
	return child(child(child(table, 0), 0), 0);
}

function lastCellParagraph(table: model.Element): model.Element {
	const lastRow = child(table, table.childCount - 1);
	const lastCell = child(lastRow, lastRow.childCount - 1);
	return child(lastCell, lastCell.childCount - 1);
}

describe('reverse row 24745 / tinymce#1968 table formats dropdown', () => {
	it('applies a configured table style when the user selects text spanning the whole table', async () => {
		const editor = await TestEditor.create(
			{
				style: { definitions: [{ name: 'default-table', element: 'table', classes: 'default-table' }] },
			},
			[Paragraph, Table, Style],
		);
		editor.setData(
			'<table><tr><td><p>A1</p></td><td><p>B1</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>',
		);
		const table = child(editor.model.getRoot('main')!, 0);
		const first = firstCellParagraph(table);
		const last = lastCellParagraph(table);
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(last, 'end')),
			);
		});

		editor.execute('style', { value: 'default-table' });

		expect(editor.getData()).toBe(
			'<table class="default-table"><tr><td><p>A1</p></td><td><p>B1</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>',
		);
		await editor.destroy();
	});
});
