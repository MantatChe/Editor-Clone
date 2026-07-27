// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HtmlComment } from '../../html-comment/src/index.js';
import { TypingTestEditor, Paragraph, Typing, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('reverse row 19131 / reference-editor#19131', () => {
	it('keeps the HTML comment when cmd-backspace deletes words in the following paragraph', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>The great things you learn from traveling</p><!-- Like all the great things on Earth --><p>Appreciation of diversity</p><p>Next</p>' },
			[Paragraph, HtmlComment, Typing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));
		for (let i = 0; i < 2; i++) {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteWordBackward' });
		}
		expect(editor.getData()).toContain('<!-- Like all the great things on Earth -->');
		destroy();
		await editor.destroy();
	});
});
