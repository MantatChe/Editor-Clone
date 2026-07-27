// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 24101 / tinymce#1336', () => {
	it('does not expose a link command value for selections that cover only part of a link', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>before <a href="https://example.com">linked text</a> after</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 7), writer.createPositionAt(paragraph, 13)));
		});
		editor.commands.get('link')?.refresh();

		expect(editor.commands.get('link')?.value).toMatchObject({ href: null });

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 13), writer.createPositionAt(paragraph, 18)));
		});
		editor.commands.get('link')?.refresh();

		expect(editor.commands.get('link')?.value).toMatchObject({ href: null });

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 7), writer.createPositionAt(paragraph, 18)));
		});
		editor.commands.get('link')?.refresh();

		expect(editor.commands.get('link')?.value).toMatchObject({ href: 'https://example.com' });
		await editor.destroy();
	});
});
