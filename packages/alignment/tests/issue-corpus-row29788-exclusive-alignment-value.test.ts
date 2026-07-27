// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Alignment } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29788 / tinymce#9816 exclusive alignment state', () => {
	it('reports only the current alignment after repeated left and center changes', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Alignment]);
		editor.setData('<p>text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('alignment', { value: 'center' });
		editor.execute('alignment', { value: 'left' });
		editor.execute('alignment', { value: 'center' });

		expect(editor.commands.get('alignment')?.value).toBe('center');
		expect(paragraph.getAttribute('alignment')).toBe('center');
		await editor.destroy();
	});
});
