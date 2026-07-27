// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 29599 / tinymce#9319 multiple tbody row insertion', () => {
	it('inserts a new row into the same tbody section instead of emitting a bare row outside the section', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'tbody', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);
		editor.setData(
			'<table>' +
				'<tbody data-section="first"><tr><td><p>A</p></td></tr></tbody>' +
				'<tbody data-section="second"><tr><td><p>B</p></td></tr></tbody>' +
				'</table>',
		);

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const secondBodyRow = table.getChild(1) as model.Element;
		const firstCell = secondBodyRow.getChild(0) as model.Element;
		const paragraph = firstCell.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		editor.execute('insertTableRowBelow');

		expect(editor.getData()).toBe(
			'<table>' +
				'<tbody data-section="first"><tr><td><p>A</p></td></tr></tbody>' +
				'<tbody data-section="second"><tr><td><p>B</p></td></tr><tr><td><p></p></td></tr></tbody>' +
				'</table><p></p>',
		);
		await editor.destroy();
	});
});
