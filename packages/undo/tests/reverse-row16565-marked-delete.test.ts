// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Bold } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo, UndoTestEditor } from './_helpers.js';

describe('reverse row 16565 / slate#350', () => {
	it('restores deleted marked text and its marks on undo', async () => {
		const editor = await UndoTestEditor.create(
			{ initialData: '<p>more <strong>than a</strong> test</p>' },
			[Paragraph, Bold, Undo],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const marked = [...paragraph.getChildren()].find(
			(child): child is model.Text => child instanceof model.Text && child.hasAttribute('bold'),
		)!;

		editor.model.change(writer => {
			writer.remove(writer.createRangeOn(marked));
		});
		expect(editor.getData()).toBe('<p>more  test</p>');

		editor.execute('undo');
		expect(editor.getData()).toBe('<p>more <strong>than a</strong> test</p>');
		const restored = [...paragraph.getChildren()].find(
			(child): child is model.Text => child instanceof model.Text && child.data === 'than a',
		)!;
		expect(restored.getAttribute('bold')).toBe(true);
		await editor.destroy();
	});
});
