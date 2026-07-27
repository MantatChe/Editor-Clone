// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LIST_INDENT_ATTRIBUTE } from '../src/index.js';
import { List, TestEditor } from './_helpers.js';

describe('issue corpus row 27838 / tinymce#5362', () => {
	it('indents an empty list item on Tab instead of inserting a tab character', async () => {
		const editor = await TestEditor.create({}, [List]);
		try {
			editor.setData('<ul><li>A</li><li></li></ul>');
			const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
			const empty = list.getChild(1) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(empty, 0)));

			const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
			editor.editing.view.fire('keydown', event);

			expect(event.defaultPrevented).toBe(true);
			expect(empty.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(1);
			expect(editor.getData()).toBe('<ul><li>A<ul><li></li></ul></li></ul>');
		} finally {
			await editor.destroy();
		}
	});
});
