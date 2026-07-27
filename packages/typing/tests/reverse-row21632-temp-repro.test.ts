// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Font, FontColorEditing } from '@editor-clone/font';

describe('reverse row 21632 / quill#2498 repro probe', () => {
	let domRoot: HTMLDivElement | undefined;

	afterEach(() => {
		domRoot?.remove();
		domRoot = undefined;
	});

	it('replacing a multi-span selection keeps selection/cursor and serialized markup stable', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData:
					'<p><strong>Project Status</strong>: <span style="color: green">Green</span> / <span style="color: yellow">Yellow</span> / <span style="color: red">Red</span></p>',
			},
			[Paragraph, BoldEditing, Font, FontColorEditing, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const root = paragraph.getChild(1) as model.Element;

		editor.model.change(writer => {
			const start = writer.createPositionAt(paragraph, 24);
			const end = writer.createPositionAt(paragraph, paragraph.maxOffset - 6);
			writer.setSelection(writer.createRange(start, end));
		});

		// Select the colored spans and replace with replacement text.
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'ok!' });

		expect(editor.getData()).toBe('<p><strong>Project Status</strong>: ok!</p>');
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.isAtStart).toBe(false);

		mounted.destroy();
		domRoot && domRoot.remove();
		domRoot = undefined;
		await editor.destroy();
	});
});
