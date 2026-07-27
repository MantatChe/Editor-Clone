// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { FontColorEditing } from '@editor-clone/font';
import { List } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28673 / tinymce#6976', () => {
	it('updates the bullet marker color when coloring existing list text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, FontColorEditing]);
		editor.setData('<ul><li>Bullet</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(item)));
		editor.execute('fontColor', { value: '#ff0000' });
		expect(editor.getData()).toBe('<ul><li style="color: #ff0000"><span style="color: #ff0000">Bullet</span></li></ul>');
		await editor.destroy();
	});
});
