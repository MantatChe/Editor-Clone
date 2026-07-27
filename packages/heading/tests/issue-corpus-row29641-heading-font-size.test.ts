import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import FontSizeEditing from '../../font/src/fontsizeediting.js';
import { HeadingEditing, TestEditor } from './_helpers.js';

describe('issue corpus row 29641 / tinymce#9441', () => {
	it('clears inline font size when selected text becomes a heading', async () => {
		const editor = await TestEditor.create(
			{ heading: { options: [{ model: 'paragraph', view: 'p', title: 'Paragraph' }, { model: 'heading1', view: 'h1', title: 'Heading 1' }] } },
			[HeadingEditing, FontSizeEditing],
		);
		editor.setData('<p><span style="font-size: 14pt">Text</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		editor.execute('heading', { value: 'heading1' });

		expect(editor.getData()).toBe('<h1>Text</h1>');
		await editor.destroy();
	});
});
