// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { List, LIST_ITEM_MODEL, LIST_MODEL } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import { HardBreak } from '@editor-clone/hard-break';
import { TodoList, TODO_LIST_COMMAND } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 8000 / reference-editor#6585', () => {
	it('splits a todo item before a soft break without crashing', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, HardBreak, TodoList]);
		editor.setData('<p>Line<br></p>');

		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(TODO_LIST_COMMAND);

		const list = root.getChild(0) as model.Element;
		expect(list.name).toBe(LIST_MODEL);
		const item = list.getChild(0) as model.Element;
		const breakOffset = item.getChildStartOffset(item.getChild(1));
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, breakOffset)));

		expect(() => {
			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			);
		}).not.toThrow();

		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Line</label></li><li><label><input type="checkbox" disabled="disabled"><br></label></li></ul>',
		);
		expect((list.getChild(1) as model.Element).name).toBe(LIST_ITEM_MODEL);
		await editor.destroy();
	});
});
