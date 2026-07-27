// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { UndoTestEditor } from './_helpers.js';

describe('reverse row 16546 / slate#325', () => {
	it('does not throw when undo is requested twice with a fresh editor', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>focused text</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 7));
		});

		expect(() => {
			editor.execute('undo');
			editor.execute('undo');
		}).not.toThrow();
		expect(() => {
			editor.commands.get('undo')?.execute();
			editor.commands.get('undo')?.execute();
		}).not.toThrow();
		expect(editor.getData()).toBe('<p>focused text</p>');
		await editor.destroy();
	});
});
