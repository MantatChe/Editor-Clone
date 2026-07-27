// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('reverse row 26091 / tinymce#3419 boundary selection bold toggle', () => {
	it('second bold command removes bold from the range just formatted from a text-boundary selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		const text = 'Please try out the features provided in this full featured example. Next text';
		editor.setData(`<p>${text}</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const start = text.indexOf(' Next') + 1;
		const end = start + 'Next'.length;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, start), writer.createPositionAt(paragraph, end)),
			);
		});

		editor.execute('bold');
		expect(editor.getData()).toContain('<strong>Next</strong>');

		editor.execute('bold');

		expect(editor.getData()).not.toContain('<strong>Next</strong>');
		expect(editor.getData()).toBe(`<p>${text}</p>`);
		await editor.destroy();
	});
});
