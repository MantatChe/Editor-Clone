// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing, LINK_HREF } from '../src/index.js';
import { Typing, TypingTestEditor } from '../../typing/tests/_helpers.js';

describe('issue corpus row 28659 / tinymce#6944', () => {
	it('does not re-enter a link after deleting text typed after the link', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><a href="https://example.test">link</a></p>' }, [Paragraph, LinkEditing, Typing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		for (const data of ['x']) {
			editor.editing.view.fire('beforeinput', new InputEvent('beforeinput', { inputType: 'insertText', data, cancelable: true, bubbles: true }));
		}
		editor.editing.view.fire('beforeinput', new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true, bubbles: true }));
		editor.editing.view.fire('beforeinput', new InputEvent('beforeinput', { inputType: 'insertText', data: 'y', cancelable: true, bubbles: true }));
		const typed = [...paragraph.getChildren()].find(child => child instanceof model.Text && child.data.includes('y')) as model.Text | undefined;
		expect(typed?.hasAttribute(LINK_HREF)).toBe(false);
		expect(editor.getData()).toContain('</a>y</p>');
		await editor.destroy();
	});
});
