// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../src/index.js';
import { TypingTestEditor } from './_helpers.js';

describe('issue corpus row 8655 / reference-editor#7816', () => {
	it('preserves formatting when input replaces a selection anchored at an attribute boundary', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, BoldEditing, Typing]);
		editor.setData('<p><strong>things</strong> on earth</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const bold = paragraph.getChild(0) as model.Text;

		editor.model.change(writer =>
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(paragraph, bold.startOffset ?? 0),
					writer.createPositionAt(paragraph, (bold.startOffset ?? 0) + bold.data.length),
				),
			),
		);

		expect(editor.commands.get('input')).toBeDefined();
		editor.execute('input', { text: 'foobar' });

		expect(editor.getData()).toBe('<p><strong>foobar</strong> on earth</p>');
		await editor.destroy();
	});
});
