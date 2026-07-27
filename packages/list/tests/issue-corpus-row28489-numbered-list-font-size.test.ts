// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { FontSizeEditing } from '@editor-clone/font';
import { List } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28489 / tinymce#6644', () => {
	it('updates numbered-list marker font size together with item text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, FontSizeEditing]);
		editor.setData('<ol><li>Numbered</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(item)));
		editor.execute('fontSize', { value: '24px' });
		expect(editor.getData()).toBe('<ol><li style="font-size: 24px"><span style="font-size: 24px">Numbered</span></li></ol>');
		await editor.destroy();
	});
});
