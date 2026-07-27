// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing } from '../../basic-styles/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { LineHeightEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 22719 / quill#3799', () => {
	it('keeps block line-height when bold is applied to selected text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LineHeightEditing, BoldEditing]);
		editor.setData('<p>sample</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(paragraph.getChild(0) as model.Text)));

		editor.execute('lineHeight', { value: '1.5' });
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(paragraph.getChild(0) as model.Text)));
		editor.execute('bold');

		expect(paragraph.getAttribute('lineHeight')).toBe('1.5');
		expect(editor.getData()).toContain('line-height:1.5');
		expect(editor.getData()).toContain('<strong>sample</strong>');
		await editor.destroy();
	});
});
