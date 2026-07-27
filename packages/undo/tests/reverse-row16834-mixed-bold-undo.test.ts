// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Bold } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { UndoTestEditor, Paragraph, Undo } from './_helpers.js';

describe('issue corpus row 16834 / slate#767', () => {
	it('restores mixed bold formatting after toggling a mixed selection and undoing', async () => {
		const editor = await UndoTestEditor.create(
			{ initialData: '<p>plain <strong>rich</strong> text</p>' },
			[Paragraph, Bold, Undo],
		);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

			editor.execute('bold');
			expect(editor.getData()).not.toBe('<p>plain <strong>rich</strong> text</p>');

			editor.execute('undo');
			expect(editor.getData()).toBe('<p>plain <strong>rich</strong> text</p>');
		} finally {
			await editor.destroy();
		}
	});
});
