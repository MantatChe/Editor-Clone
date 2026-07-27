// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter } from '../../enter/src/index.js';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 24012 / tinymce#1245 Enter after link', () => {
	it('does not carry linkHref to text typed after pressing Enter at the end of a link', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, Enter]);
		editor.setData('<p><a href="https://example.com">linked</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
		editor.model.change(writer => {
			const position = editor.model.selection.getFirstPosition()!;
			writer.insertText(
				'plain',
				Object.fromEntries(editor.model.selection.getAttributes()),
				position.parent as model.Element,
				position.offset,
			);
		});

		expect(editor.getData()).toBe(
			'<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">linked</a></p><p>plain</p>',
		);
		await editor.destroy();
	});
});
