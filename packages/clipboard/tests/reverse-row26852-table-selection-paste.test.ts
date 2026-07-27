// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import TableEditing from '../../table/src/tableediting.js';
import { TABLE_CELL_SELECTED } from '../../table/src/constants.js';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

function tableAt(editor: TestEditor, index: number): model.Element {
	const root = editor.model.getRoot('main')!;
	return [...root.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === 'table',
	)[index]!;
}

function cellAt(table: model.Element, row: number, column: number): model.Element {
	return (table.getChild(row) as model.Element).getChild(column) as model.Element;
}

describe('reverse row 26852 / tinymce#4283 table selection paste', () => {
	it('replaces selected table cells with a matching pasted table instead of nesting a table', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, TableEditing, Clipboard]);
		editor.setData(
			'<table><tr><td><p>A1</p></td><td><p>A2</p></td></tr><tr><td><p>A3</p></td><td><p>A4</p></td></tr></table>' +
				'<table><tr><td><p>B1</p></td><td><p>B2</p></td></tr><tr><td><p>B3</p></td><td><p>B4</p></td></tr></table>',
		);
		const targetTable = tableAt(editor, 1);
		editor.model.change(writer => {
			for (const [row, column] of [
				[0, 0],
				[0, 1],
				[1, 0],
				[1, 1],
			] as const) {
				writer.setAttribute(TABLE_CELL_SELECTED, true, cellAt(targetTable, row, column));
			}
			writer.setSelection(writer.createPositionAt(cellAt(targetTable, 0, 0).getChild(0) as model.Element, 0));
		});

		editor.editing.view.fire(
			'paste',
			createPasteEvent(
				'<table><tr><td><p>X1</p></td><td><p>X2</p></td></tr><tr><td><p>X3</p></td><td><p>X4</p></td></tr></table>',
				'X1\tX2\nX3\tX4',
			),
		);

		const data = editor.getData();
		expect(data.match(/<table/g)?.length).toBe(2);
		expect(data).not.toContain('<td><table');
		expect(data).toContain('<td><p>X1</p></td><td><p>X2</p></td>');
		expect(data).toContain('<td><p>X3</p></td><td><p>X4</p></td>');
		await editor.destroy();
	});
});
