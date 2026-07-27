// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Quill issue row 21776 / quill#2653', () => {
	it('replaces a selection crossing a formatted-run boundary without leaking its format', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>hi <strong>#idea</strong> !!!</p>' }, [
			Paragraph,
			BoldEditing,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer =>
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 3), writer.createPositionAt(paragraph, 12))),
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });
			expect(editor.getData()).toBe('<p>hi x</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
