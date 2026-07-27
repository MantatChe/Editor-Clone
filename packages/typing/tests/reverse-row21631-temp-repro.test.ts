// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { BoldEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { HeadingEditing } from '@editor-clone/heading';
import { CodeEditing } from '@editor-clone/basic-styles';
import { CodeBlockEditing } from '@editor-clone/code-block';
import { List } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import { AutoformatEditing } from '../../autoformat/src/index.js';
import { flushAutoformat, TestEditor } from '../../autoformat/tests/_helpers.js';

describe('reverse row 21631 / quill#2497 repro probe', () => {
	it('typing "2. " at line start stays plain text', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			List,
			AutoformatEditing,
			CodeEditing,
		]);
		editor.setData('<p></p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText('2. ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, 3));
		});
		await flushAutoformat(editor);

		expect(editor.getData()).toBe('<p>2. </p>');
		await editor.destroy();
	});
});
