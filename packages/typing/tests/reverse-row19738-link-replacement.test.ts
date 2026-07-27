import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '@editor-clone/link';
import { Typing } from '@editor-clone/typing';
import { TypingTestEditor } from './_helpers.js';

describe('reverse row 19738 / quill#244 link replacement', () => {
	it('keeps the link when all existing link text is deleted before replacement typing', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><a href="https://example.com">old</a></p>' },
			[Paragraph, LinkEditing, Typing],
		);

		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 3)));
			});
			editor.model.change(writer => {
				const range = editor.model.selection.getFirstRange();
				if (!range) throw new Error('selection range missing');
			});
			editor.editing.view.fire(
				'beforeinput',
				new InputEvent('beforeinput', { inputType: 'deleteContentBackward', bubbles: true, cancelable: true }),
			);
			editor.editing.view.fire(
				'beforeinput',
				new InputEvent('beforeinput', { inputType: 'insertText', data: 'new', bubbles: true, cancelable: true }),
			);

			expect(editor.getData()).toBe(
				'<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">new</a></p>',
			);
		} finally {
			await editor.destroy();
		}
	});
});
