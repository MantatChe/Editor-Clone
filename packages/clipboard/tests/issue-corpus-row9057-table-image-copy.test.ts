// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Image } from '@editor-clone/image';
import { Table } from '../../table/src/index.js';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

function copyEvent(): ClipboardEvent & { readonly written: Map<string, string> } {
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

describe('Issue corpus row 9057 / reference-editor#8347', () => {
	it('copies a selected table range when the top-left cell contains an image', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Image, Table, Clipboard]);
		editor.setData(
			`<table><tr><td><figure class="image"><img src="${PNG}" alt="picture"></figure></td><td><p>right</p></td></tr>` +
			'<tr><td><p>below</p></td><td><p>target</p></td></tr></table>',
		);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		const copied = copyEvent();
		editor.editing.view.fire('copy', copied);

		expect(copied.preventDefault).toHaveBeenCalledTimes(1);
		expect(copied.written.get('text/html')).toContain('<img');
		expect(copied.written.get('text/html')).toContain('picture');

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const targetCell = (table.getChild(1) as model.Element).getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(targetCell, 0)));
		editor.editing.view.fire('paste', {
			preventDefault: vi.fn(),
			clipboardData: {
				getData: (type: string) => copied.written.get(type) ?? '',
			},
		} as unknown as ClipboardEvent);

		expect(editor.getData()).toContain('picture');
		await editor.destroy();
	});
});
