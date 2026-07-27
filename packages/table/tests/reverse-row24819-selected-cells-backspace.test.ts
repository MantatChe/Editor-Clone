// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../../typing/src/index.js';
import { Table, TABLE_CELL, TABLE_CELL_SELECTED } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function firstTable(editor: TestEditor): model.Element {
	return [...editor.model.getRoot('main')!.getChildren()].find(
		(child): child is model.Element => child instanceof model.Element && child.name === 'table',
	)!;
}

function cellAt(table: model.Element, rowIndex: number, cellIndex: number): model.Element {
	const row = table.getChild(rowIndex) as model.Element;
	const cell = row.getChild(cellIndex) as model.Element;
	expect(cell.name).toBe(TABLE_CELL);
	return cell;
}

function selectCell(editor: TestEditor, rowIndex: number, cellIndex: number): void {
	editor.model.change(writer => {
		const cell = cellAt(firstTable(editor), rowIndex, cellIndex);
		const paragraph = cell.getChild(0) as model.Element;
		writer.setSelection(writer.createPositionAt(paragraph, 0));
	});
}

function refresh(editor: TestEditor): void {
	for (const [, command] of editor.commands) command.refresh();
}

function dispatchDeleteBeforeInput(editor: TestEditor, inputType: 'deleteContentBackward' | 'deleteContentForward'): InputEvent {
	const event = new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true });
	if (event.inputType !== inputType) {
		Object.defineProperty(event, 'inputType', { value: inputType, configurable: true });
	}
	editor.editing.view.fire('beforeinput', event);
	return event;
}

describe('reverse row 24819 / tinymce#2042 selected table-cell delete', () => {
	it('Backspace over selected multiple table cells clears every selected cell, not only the anchor cell', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, Typing]);
		editor.setData('<table><tr><td><p>A1</p></td><td><p>B1</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>');

		selectCell(editor, 0, 0);
		refresh(editor);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
		refresh(editor);

		expect(cellAt(firstTable(editor), 0, 0).getAttribute(TABLE_CELL_SELECTED)).toBe(true);
		expect(cellAt(firstTable(editor), 1, 1).getAttribute(TABLE_CELL_SELECTED)).toBe(true);

		const event = dispatchDeleteBeforeInput(editor, 'deleteContentBackward');

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<table><tr><td><p></p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table>');
		expect(cellAt(firstTable(editor), 0, 0).getAttribute(TABLE_CELL_SELECTED)).toBeUndefined();
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).parent).toBe(cellAt(firstTable(editor), 0, 0));

		await editor.destroy();
	});
});
