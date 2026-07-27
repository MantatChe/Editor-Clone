// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontSizeEditing } from '@editor-clone/font';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../../typing/src/index.js';
import { List, TestEditor } from './_helpers.js';

function beforeInput(editor: TestEditor, init: InputEventInit): InputEvent {
	const event = new InputEvent('beforeinput', { bubbles: true, cancelable: true, ...init });
	editor.editing.view.fire('beforeinput', event);
	return event;
}

describe('reverse row 23302 / slab/quill#4716 list font-size continuation', () => {
	it('continues the current font size when Enter creates the next list item and typing starts there', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, FontSizeEditing, Typing]);
		editor.setData('<ul><li><span style="font-size: 20px">large bullet</span></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		const enter = beforeInput(editor, { inputType: 'insertParagraph' });
		beforeInput(editor, { inputType: 'insertText', data: 'next' });

		expect(enter.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			'<ul><li style="font-size: 20px"><span style="font-size: 20px">large bullet</span></li><li style="font-size: 20px"><span style="font-size: 20px">next</span></li></ul>',
		);
		await editor.destroy();
	});
});
