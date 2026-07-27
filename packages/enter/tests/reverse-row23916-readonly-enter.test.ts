// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter, TestEditor, enterBlock } from './_helpers.js';

function firstParagraph(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

describe('global row 23916 / tinymce#1153 readonly Enter behavior', () => {
	it('does not split or delete content when Enter is pressed after focusing read-only content', async () => {
		const editor = await TestEditor.create({ initialData: '<p>readonly content</p>' }, [Paragraph, Enter]);
		const paragraph = firstParagraph(editor);

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 8));
		});
		editor.isReadOnly = true;

		const keydown = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', keydown);

		expect(keydown.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>readonly content</p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(8);

		await editor.destroy();
	});

	it('keeps content unchanged for readonly insertParagraph beforeinput and direct enterBlock calls', async () => {
		const editor = await TestEditor.create({ initialData: '<p>readonly content</p>' }, [Paragraph, Enter]);
		const paragraph = firstParagraph(editor);

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 8));
		});
		editor.isReadOnly = true;

		const beforeinput = new InputEvent('beforeinput', {
			inputType: 'insertParagraph',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', beforeinput);
		enterBlock(editor, { inputType: 'insertParagraph', inputKey: 'Enter' });

		expect(beforeinput.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>readonly content</p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(8);

		await editor.destroy();
	});
});
