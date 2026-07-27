// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { ColorEditing } from '../../color/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchCompositionEvent, dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus row 22021 / quill#2933', () => {
	it('keeps Korean composition text when a color is applied at the caret', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>가</p>' },
			[Paragraph, Typing, ColorEditing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
			editor.execute('fontColor', { value: '#ff0000' });
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

			dispatchCompositionEvent(domRoot, 'compositionstart');
			dispatchCompositionEvent(domRoot, 'compositionupdate', 'ㄱ');
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertCompositionText', data: 'ㄱ' });
			dispatchCompositionEvent(domRoot, 'compositionend', '가');

			const text = [...paragraph.getChildren()]
				.filter(node => node instanceof model.Text)
				.map(node => node.data)
				.join('');
			expect(text).toBe('가가');
			expect(editor.getData()).toContain('color: #ff0000');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
