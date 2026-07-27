// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ItalicEditing } from '../../basic-styles/src/index.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

function findText(root: model.Element | model.DocumentFragment, text: string): model.Text | null {
	for (const child of root.getChildren()) {
		if (child instanceof model.Text && child.data === text) return child;
		if (child instanceof model.Element) {
			const found = findText(child, text);
			if (found) return found;
		}
	}
	return null;
}

describe('reverse row 25999 / tinymce#3309 delete multiple formatted lines', () => {
	let domRoot: HTMLDivElement | undefined;

	afterEach(() => {
		domRoot?.remove();
		domRoot = undefined;
	});

	it('keeps the deleted multi-line formatting as the pending style for immediate replacement typing', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData:
					'<p><strong><em>one</em></strong></p><p><strong><em>two</em></strong></p><p><strong><em>three</em></strong></p>',
			},
			[Paragraph, BoldEditing, ItalicEditing, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		const second = root.getChild(1) as model.Element;
		const third = root.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(second, 0), writer.createPositionAt(third, 'end')));
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'new' });

		const inserted = findText(editor.model.getRoot('main')!, 'new');
		expect(inserted?.getAttribute('bold')).toBe(true);
		expect(inserted?.getAttribute('italic')).toBe(true);
		destroy();
		await editor.destroy();
	});
});
