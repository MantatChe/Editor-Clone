// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HardBreak } from '@editor-clone/hard-break';
import { Paragraph } from '@editor-clone/paragraph';
import { List, TestEditor } from './_helpers.js';

describe('reverse row 25613 / tinymce#2865 hard-break separated selection to list', () => {
	it('turns selected lines separated by hard breaks into separate list items', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HardBreak, List]);
		editor.setData('<p>item1<br>item2<br>item3</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		editor.execute('bulletedList');

		expect(editor.getData()).toBe('<ul><li>item1</li><li>item2</li><li>item3</li></ul>');
		await editor.destroy();
	});
});
