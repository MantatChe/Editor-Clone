// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 24536 / tinymce#1763 horizontal line in empty paragraph', () => {
	it('replaces the selected empty paragraph instead of leaving blank paragraphs above and below the line', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>one</p><p>&nbsp;</p><p>two</p>');
		const root = editor.model.getRoot('main')!;
		const emptyParagraph = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(emptyParagraph, 'end')));

		editor.execute('horizontalLine');

		expect(editor.getData()).toBe('<p>one</p><hr><p></p><p>two</p>');
		expect(root.childCount).toBe(4);
		expect((root.getChild(1) as model.Element).name).toBe('horizontalLine');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(2));
		await editor.destroy();
	});
});
