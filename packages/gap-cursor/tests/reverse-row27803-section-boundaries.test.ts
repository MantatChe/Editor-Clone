// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { GapCursor } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

function setSelectionAt(editor: TestEditor, element: model.Element, offset: number | 'end'): void {
	editor.model.change(writer => writer.setSelection(writer.createPositionAt(element, offset)));
}

function key(editor: TestEditor, keyName: string): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: keyName, cancelable: true, bubbles: true });
	editor.editing.view.fire('keydown', event);
	return event;
}

describe('reverse row 27803 / tinymce#5324 section boundary cursor movement', () => {
	it('moves the gap cursor before and after a preserved section element', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>A</p><section><p>Inside</p></section><p>B</p>',
				generalHtmlSupport: {
					allow: [{ name: 'section', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, GapCursor],
		);

		setSelectionAt(editor, child(editor, 0), 'end');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);

		expect(key(editor, 'Enter').defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>A</p><section><p>Inside</p></section><p></p><p>B</p>');
		await editor.destroy();
	});
});
