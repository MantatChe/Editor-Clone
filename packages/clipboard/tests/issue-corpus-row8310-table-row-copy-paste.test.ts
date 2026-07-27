// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '@editor-clone/table';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, Table, Clipboard]);
		return editor;
	}
}

function clipboardEvent(payload: Map<string, string>): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			setData: (type: string, value: string) => payload.set(type, value),
			getData: (type: string) => payload.get(type) ?? '',
		},
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 8310 / reference-editor#7335', () => {
	it('copies a selected table row as clipboard HTML and pastes it into another row', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure class="table"><table><tbody><tr><td>source</td></tr><tr><td>target</td></tr></tbody></table></figure>',
		});
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const sourceRow = table.getChild(0) as model.Element;
		const sourceCell = sourceRow.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(sourceCell, 0)));
		editor.execute('selectTableRow');

		const payload = new Map<string, string>();
		editor.editing.view.fire('copy', clipboardEvent(payload));
		expect(payload.get('text/html')).toContain('<table>');
		expect(payload.get('text/html')).toContain('source');

		const targetRow = table.getChild(1) as model.Element;
		const targetCell = targetRow.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(targetCell, 0)));
		editor.editing.view.fire('paste', clipboardEvent(payload));

		expect(editor.getData()).toContain('source');
		const rowsAfterPaste = [...table.getChildren()].filter(child => child instanceof model.Element);
		expect(rowsAfterPaste).toHaveLength(3);
		await editor.destroy();
	});
});
