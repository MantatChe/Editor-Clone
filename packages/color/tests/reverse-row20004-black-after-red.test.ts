import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontColorEditing } from '@editor-clone/font';
import { ParagraphEditing, TestEditor } from './_helpers.js';

describe('reverse row 20004 / quill#642', () => {
	it('recolors the same selected text from red to black', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorEditing]);
		try {
			editor.setData('<p>text</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

			editor.execute('fontColor', { value: '#ff0000' });
			editor.execute('fontColor', { value: '#000000' });

			expect(editor.getData()).toBe('<p><span style="color: #000000">text</span></p>');
		} finally {
			await editor.destroy();
		}
	});
});
