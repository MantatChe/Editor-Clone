// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { FontColorEditing, FontBackgroundColorEditing } from '../../font/src/index.js';
import { AutoformatEditing } from '../src/index.js';
import { TestEditor, flushAutoformat } from './_helpers.js';

describe('issue corpus row 15010 / reference-editor#17365', () => {
	it('preserves active font color and background color when autoformat creates a bullet', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			FontColorEditing,
			FontBackgroundColorEditing,
			List,
			AutoformatEditing,
		]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(
			writer => {
				writer.insertText('* ', { fontColor: '#ff0000', fontBackgroundColor: '#ffff00' }, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, 2));
				writer.setSelectionAttribute('fontColor', '#ff0000');
				writer.setSelectionAttribute('fontBackgroundColor', '#ffff00');
			},
			{ undoGroup: 'typing:row-15010', inputText: ' ' },
		);
		await flushAutoformat();

		const listItem = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(listItem.name).toBe('listItem');

		editor.model.change(writer => {
			const position = editor.model.selection.getFirstPosition()!;
			writer.insertText('Item', Object.fromEntries(editor.model.selection.getAttributes()), position);
			writer.setSelection(writer.createPositionAt(position.parent, position.offset + 4));
		});

		const text = [...listItem.getChildren()].find(child => child instanceof model.Text) as model.Text;
		expect(text.getAttribute('fontColor')).toBe('#ff0000');
		expect(text.getAttribute('fontBackgroundColor')).toBe('#ffff00');
		await editor.destroy();
	});
});
