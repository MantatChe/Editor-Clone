// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('global row 2141 / reference-editor#3049 code-point backward delete', () => {
	it('deletes only the combining mark before the caret', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>a\u0301</p>' }, [Paragraph, Typing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));

		const event = new InputEvent('beforeinput', {
			inputType: 'deleteContentBackward',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>a</p>');
		await editor.destroy();
	});
});
