// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Bold, Italic } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { UndoTestEditor, Paragraph, Undo } from './_helpers.js';

describe('issue corpus row 16876 / slate#833', () => {
	it('restores mixed bold and italic marks in their original order after undo', async () => {
		const original = '<p><strong>ch</strong> text <em>mu</em></p>';
		const editor = await UndoTestEditor.create({ initialData: original }, [Paragraph, Bold, Italic, Undo]);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
			editor.model.change(writer => writer.remove(writer.createRangeIn(paragraph)));
			expect(editor.getData()).toBe('<p></p>');

			editor.execute('undo');
			expect(editor.getData()).toBe(original);
		} finally {
			await editor.destroy();
		}
	});
});
