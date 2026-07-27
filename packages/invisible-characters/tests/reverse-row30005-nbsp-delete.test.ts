// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import {
	INVISIBLE_CHARACTERS_COMMAND,
	INVISIBLE_CHARACTERS_MARKER_CLASS,
	InvisibleCharacters,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 30005 / tinymce#10667 deleting nbsp with visual characters', () => {
	it('deletes only the nbsp and keeps the caret at its former position', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, InvisibleCharacters]);
		try {
			editor.setData('<p>A&nbsp;B</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
			editor.ui.view.editableView.element.innerHTML = '<p>A&nbsp;B</p>';
			editor.execute(INVISIBLE_CHARACTERS_COMMAND);

			expect(
				editor.ui.view.editableView.element.querySelector(
					`.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="nbsp"]`,
				),
			).not.toBeNull();

			const event = new InputEvent('beforeinput', {
				inputType: 'deleteContentBackward',
				bubbles: true,
				cancelable: true,
			});
			editor.editing.view.fire('beforeinput', event);

			expect(event.defaultPrevented).toBe(true);
			expect(editor.getData()).toBe('<p>AB</p>');
			expect(editor.model.selection.getFirstPosition().offset).toBe(1);
		} finally {
			await editor.destroy();
		}
	});
});
