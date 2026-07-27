// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { UndoTestEditor } from './_helpers.js';

describe('exact replay row 18031 / slate#2891', () => {
	it('retains redo after undo followed by a selection/focus change', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p></p>' });
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.insertText('abc', paragraph, 0));
			editor.execute('undo');
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
			expect(editor.commands.get('redo')?.isEnabled).toBe(true);
			editor.execute('redo');
			expect(editor.getData()).toBe('<p>abc</p>');
		} finally {
			await editor.destroy();
		}
	});
});
