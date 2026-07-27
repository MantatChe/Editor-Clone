// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table, TABLE_CELL_SELECTED } from '../../table/src/index.js';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createClipboardWriteEvent(): ClipboardEvent & { readonly written: Map<string, string> } {
	const written = new Map<string, string>();
	return {
		written,
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => written.get(type) ?? '',
			setData: (type: string, value: string) => written.set(type, value),
		},
	} as unknown as ClipboardEvent & { readonly written: Map<string, string> };
}

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 27196: table-cell copy and paste', () => {
	it('serializes the selected table cells as table HTML instead of ignoring the collapsed text selection', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Table, Clipboard]);
		editor.setData(
			'<table>' +
				'<tr><td><p>A</p></td><td><p>B</p></td></tr>' +
				'<tr><td><p>C</p></td><td><p>D</p></td></tr>' +
			'</table><p>After</p>',
		);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		const copy = createClipboardWriteEvent();

		editor.editing.view.fire('copy', copy);

		expect(copy.preventDefault).toHaveBeenCalledTimes(1);
		expect(copy.written.get('text/html')).toContain('<table');
		expect(copy.written.get('text/html')).toContain('<td><p>A</p></td><td><p>B</p></td>');
		expect(copy.written.get('text/plain')).toBe('A\tB');
		expect(copy.written.get('text/html')).not.toContain(TABLE_CELL_SELECTED);

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstRow = table.getChild(0) as model.Element;
		expect((firstRow.getChild(0) as model.Element).getAttribute(TABLE_CELL_SELECTED)).toBe(true);
		expect((firstRow.getChild(1) as model.Element).getAttribute(TABLE_CELL_SELECTED)).toBe(true);

		const targetParagraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(targetParagraph, 0)));
		editor.editing.view.fire(
			'paste',
			createPasteEvent(copy.written.get('text/html') ?? '', copy.written.get('text/plain') ?? ''),
		);

		const data = editor.getData();
		expect(data.match(/<table/g)?.length).toBe(2);
		expect(data).toContain('<td><p>A</p></td><td><p>B</p></td>');
		expect(data).toContain('<p>After</p>');
		await editor.destroy();
	});
});
