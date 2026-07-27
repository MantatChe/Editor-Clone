// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkEditing } from '../../link/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../../typing/src/index.js';
import { HardBreak, HARD_BREAK_COMMAND } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function inputEvent(inputType: string, data: string | null = null): InputEvent {
	return new InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true });
}

describe('reverse row 25823 / tinymce#3112 Shift+Enter after link', () => {
	it('inserts the hard break and following text outside a boundary-adjacent link', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, HardBreak, Typing]);
		editor.setData('<p><a href="https://example.com">link</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(HARD_BREAK_COMMAND);
		editor.editing.view.fire('beforeinput', inputEvent('insertText', 'text'));

		const data = editor.getData();
		expect(data).toMatch(/^<p><a href="https:\/\/example\.com"[^>]*>link<\/a><br>text<\/p>$/u);
		expect(data).not.toContain('link<br>text</a>');
		await editor.destroy();
	});
});
