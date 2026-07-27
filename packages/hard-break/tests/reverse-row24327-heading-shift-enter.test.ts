// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Enter } from '@editor-clone/enter';
import { model } from '@editor-clone/engine';
import { HardBreak, TestEditor } from './_helpers.js';
import { Heading } from '../../heading/dist/index.js';

describe('global row 24327 / tinymce#1545 heading Shift+Enter behavior', () => {
	it('starts a paragraph after a heading when Shift+Enter is pressed at the heading end', async () => {
		const editor = await TestEditor.create(
			{
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
					],
				},
				initialData: '<h1>Heading</h1>',
			},
			[Heading, HardBreak, Enter],
		);
		const heading = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<h1>Heading</h1><p></p>');
		const caret = editor.model.selection.getFirstPosition();
		expect((caret?.parent as model.Element).name).toBe('paragraph');
		expect(caret?.offset).toBe(0);
		await editor.destroy();
	});
});
