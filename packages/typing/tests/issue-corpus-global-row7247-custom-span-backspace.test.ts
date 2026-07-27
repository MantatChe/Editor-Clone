// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TypingTestEditor, Typing, Paragraph, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus global row 7247 / reference-editor#5781', () => {
	it('deletes a custom inline span from the end without throwing', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Typing]);
		const domRoot = document.createElement('div');
		document.body.append(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			editor.model.schema.register('customSpan', {
				isInline: true,
				isContent: true,
				allowIn: '$block',
				allowChildren: '$text',
			});
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
				editor.model.change(writer => {
					const span = writer.createElement('customSpan');
					writer.appendText('before ', paragraph);
					writer.append(span, paragraph);
					writer.appendText('gray text', span);
					writer.setSelection(writer.createPositionAt(span, 'end'));
				});

			expect(() => {
				for (let i = 0; i < 'gray text'.length; i++) {
					dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
				}
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			}).not.toThrow();
			expect(editor.getData()).toBe('<p>before </p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
