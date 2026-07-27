// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { AutoLink, LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function keyEvent(key: string): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
}

describe('reverse row 30057 / tinymce#11109 mailto autolink usability', () => {
	it('autolinks a typed email address and unwraps the conversion with one Backspace', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		try {
			editor.setData('<p></p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => {
				writer.insertText('person@example.com ', paragraph, 0);
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			});
			await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

			expect(editor.getData()).toBe(
				'<p><a href="mailto:person@example.com">person@example.com</a> </p>',
			);

			const handled = editor.keystrokes.press(keyEvent('Backspace'));
			await Promise.resolve();

			expect(handled).toBe(true);
			expect(editor.getData()).toBe('<p>person@example.com </p>');
		} finally {
			await editor.destroy();
		}
	});
});
