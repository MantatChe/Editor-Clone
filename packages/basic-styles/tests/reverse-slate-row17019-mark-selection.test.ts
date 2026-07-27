// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('Slate issue replay: row 17019 / slate#1113', () => {
	it('keeps mark state coherent after toggling at a boundary without typing', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>plain <strong>bold</strong> tail</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute('bold');
		editor.execute('bold');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 6)));
		const command = editor.commands.get('bold');
		expect(command?.value).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 10)),
			);
		});
		editor.execute('bold');

		expect([...paragraph.getChildren()].some(child => child instanceof model.Text && child.hasAttribute('bold'))).toBe(false);
		await editor.destroy();
	});
});
