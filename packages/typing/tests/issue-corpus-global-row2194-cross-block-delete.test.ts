// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Heading } from '../../heading/src/index.js';
import { Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('global row 2194 / reference-editor#3051 cross-block deletion', () => {
	it('merges the remaining tail into the heading after deleting across blocks', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<h2>Hello world!</h2><p>This is text.</p>' },
			[Paragraph, Heading, Typing],
		);
		const root = editor.model.getRoot('main')!;
		const heading = root.getChild(0) as model.Element;
		const paragraph = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(heading, 8), writer.createPositionAt(paragraph, 2)),
			);
		});

		const event = new InputEvent('beforeinput', {
			inputType: 'deleteContentBackward',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<h2>Hello wois is text.</h2>');
		await editor.destroy();
	});
});
