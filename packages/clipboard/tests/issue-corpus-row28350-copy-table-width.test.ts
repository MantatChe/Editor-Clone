// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28350 / tinymce#6423', () => {
	it('keeps a copied table width in the clipboard HTML', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Table, Clipboard]);
		editor.setData('<table style="width:100%"><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));
		let copied = '';
		const copy = { preventDefault: vi.fn(), clipboardData: { setData: (type: string, value: string) => { if (type === 'text/html') copied = value; } } } as unknown as ClipboardEvent;
		editor.editing.view.fire('copy', copy);
		expect(copy.preventDefault).toHaveBeenCalledTimes(1);
		expect(copied).toContain('width:100%');
		expect(copied).toContain('<table');
		await editor.destroy();
	});
});
