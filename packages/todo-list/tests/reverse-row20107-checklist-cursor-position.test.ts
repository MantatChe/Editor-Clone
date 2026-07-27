// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { TODO_LIST_COMMAND } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 20107 / reference-editor#20107', () => {
	it('places the model caret at the text position after creating a checklist item', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Task</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(TODO_LIST_COMMAND);

		const item = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Element;
		const position = editor.model.selection.getFirstPosition();
		expect(position?.parent).toBe(item);
		expect(position?.offset).toBe(item.maxOffset);
		const label = editor.editing.mapper.toViewElement(item)?.getChild(0) as view.ViewElement | undefined;
		expect(label?.getAttribute('style')).toContain('gap:.35em');
		await editor.destroy();
	});
});
