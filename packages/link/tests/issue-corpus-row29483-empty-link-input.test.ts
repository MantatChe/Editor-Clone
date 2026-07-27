// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29483 / tinymce#9057 empty link input', () => {
	it('does not create a hostname-relative link when the href is empty', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);
		editor.setData('<p>text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		editor.execute('link', { href: '' });

		expect(editor.getData()).toBe('<p>text</p>');
		expect(editor.getData()).not.toContain('href=');
		await editor.destroy();
	});
});
