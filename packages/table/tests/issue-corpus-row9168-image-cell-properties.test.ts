// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Image } from '../../image/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('Issue corpus row 9168 / reference-editor#8511', () => {
	it('keeps an image-only table cell selectable for cell properties', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Image, Table]);
		editor.setData(
			`<table><tr><td><figure class="image"><img src="${PNG}" alt="picture"></figure></td><td><p>text</p></td></tr></table>`,
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const imageCell = (table.getChild(0) as model.Element).getChild(0) as model.Element;

		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 0 });
		expect(imageCell.getAttribute('tableCellSelected')).toBe(true);
		editor.commands.get('cellProperties')?.refresh();
		expect(editor.commands.get('cellProperties')?.isEnabled).toBe(true);

		editor.execute('cellProperties', { alignment: 'center' });
		expect(imageCell.getAttribute('tableCellAlignment')).toBe('center');
		expect(editor.getData()).toContain('picture');
		await editor.destroy();
	});
});
