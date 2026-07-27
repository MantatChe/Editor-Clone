import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { SubscriptEditing } from '@editor-clone/basic-styles';
import { FontSizeEditing } from '../src/index.js';
import {
	ParagraphEditing,
	StrikethroughEditing,
	TestEditor,
} from './_helpers.js';

describe('issue corpus row 29998 / tinymce#10611', () => {
	it('keeps script and strike formatting after a normal font-size update', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			FontSizeEditing,
			SubscriptEditing,
			StrikethroughEditing,
		]);
		editor.setData('<p>formula</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('subscript');
		editor.execute('fontSize', { value: '16px' });
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('strikethrough');

		const result = editor.getData();
		expect(result).toContain('<sub>');
		expect(result).toContain('<s>');
		expect(text.getAttribute('subscript')).toBe(true);
		expect(text.getAttribute('strikethrough')).toBe(true);

		await editor.destroy();
	});
});
