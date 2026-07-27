// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '../../list/src/index.js';
import { Alignment } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28656 / tinymce#6938', () => {
	it('aligns both list text and the list marker', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Alignment]);
		editor.setData('<ul><li>One</li><li>Two</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRange(
			writer.createPositionAt(list.getChild(0) as model.Element, 0),
			writer.createPositionAt(list.getChild(1) as model.Element, 'end'),
		)));
		editor.execute('alignment', { value: 'center' });
		for (const child of list.getChildren()) expect((child as model.Element).getAttribute('alignment')).toBe('center');
		expect(editor.getData()).toContain('list-style-position: inside;text-align:center');
		await editor.destroy();
	});
});
