import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { FontSizeEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29649 / tinymce#9465', () => {
	it('keeps an empty line font size when a different empty line is updated', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FontSizeEditing]);
		editor.setData('<p>line 1</p><p></p><p></p><p>line 4</p>');
		const root = editor.model.getRoot('main')!;
		const line2 = root.getChild(1) as model.Element;
		const line3 = root.getChild(2) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(line2, 0));
		});
		editor.execute('fontSize', { value: '24px' });
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(line3, 0));
		});
		editor.execute('fontSize', { value: '36px' });

		expect(line2.getAttribute('fontSize')).toBe('24px');
		expect(line3.getAttribute('fontSize')).toBe('36px');

		await editor.destroy();
	});
});
