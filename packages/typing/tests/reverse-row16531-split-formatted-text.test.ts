// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Bold } from '@editor-clone/basic-styles';
import { Code } from '@editor-clone/basic-styles';
import { Enter } from '@editor-clone/enter';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing, TypingTestEditor } from './_helpers.js';

describe('reverse row 16531 / slate#304', () => {
	it('does not duplicate the styled suffix after splitting and typing', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>much</strong></p>' }, [
			Paragraph,
			Bold,
			Enter,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});

		const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', enter);

		expect(enter.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p><strong>mu</strong></p><p><strong>ch</strong></p>');

		const insert = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'a',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', insert);

		expect(insert.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p><strong>mu</strong></p><p><strong>ach</strong></p>');
		await editor.destroy();
	});

	it('keeps the code mark continuous after the same split-and-type sequence', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><code>textarea</code></p>' }, [
			Paragraph,
			Code,
			Enter,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 4));
		});
		const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', enter);

		const insert = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'f',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', insert);

		expect(editor.getData()).toBe('<p><code>text</code></p><p><code>farea</code></p>');
		await editor.destroy();
	});
});
