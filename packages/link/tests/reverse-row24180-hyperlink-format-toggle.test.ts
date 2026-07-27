// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 24180 / tinymce#1417', () => {
	it('removes bold and italic formatting when a selected hyperlink is toggled a second time', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, BoldEditing, ItalicEditing]);
		editor.setData('<p><a href="/docs">linked text</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 11)),
			);
		});

		editor.execute('bold');
		editor.execute('italic');
		await Promise.resolve();
		expect(editor.getData()).toBe('<p><a href="/docs"><em><strong>linked text</strong></em></a></p>');

		editor.execute('bold');
		editor.execute('italic');
		await Promise.resolve();
		expect(editor.getData()).toBe('<p><a href="/docs">linked text</a></p>');
		await editor.destroy();
	});
});
