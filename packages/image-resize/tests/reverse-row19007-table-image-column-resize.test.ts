// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Image } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { ImageResize, IMAGE_WIDTH } from '../src/index.js';
import { MountedTestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus row 19007', () => {
	it('keeps an image-containing table content-sized when the image is resized', async () => {
		const editor = await MountedTestEditor.create({}, [Paragraph, Image, ImageResize, Table]);
		editor.setData(
			`<table><tr><td><figure class="image"><img src="${PNG}" style="width:240px" alt="pixel"></figure></td>` +
				'<td><p>neighbour</p></td></tr></table>',
		);
		editor.editing.forceRender();

		const tableModel = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = (tableModel.getChild(0) as model.Element).getChild(0) as model.Element;
		const image = [...cell.getChildren()].find(
			child => child instanceof model.Element && (child.name === 'image' || child.name === 'imageInline'),
		) as model.Element;
		const tableView = editor.editing.mapper.toViewElement(tableModel)!;
		const tableDom = editor.editableElement.querySelector('table')!;

		expect(tableView.getAttribute('style')).toContain('table-layout:auto');
		expect(tableDom.style.tableLayout).toBe('auto');

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		editor.execute('resizeImage', { width: '96px', image });

		expect(image.getAttribute(IMAGE_WIDTH)).toBe('96px');
		expect(tableDom.style.tableLayout).toBe('auto');
		await editor.destroy();
	});
});
