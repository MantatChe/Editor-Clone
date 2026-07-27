// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { model } from '@editor-clone/engine';
import { findLastTextPosition } from '@editor-clone/typing';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

function setDomCaret(textNode: Text, offset: number): void {
	const range = document.createRange();
	range.setStart(textNode, offset);
	range.collapse(true);
	const sel = window.getSelection()!;
	sel.removeAllRanges();
	sel.addRange(range);
}

describe('P0-S12 regression — caret after backspace at paragraph end', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('three backspaces then insertText appends instead of wiping the paragraph', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>Hello world.</p>' });

		const editable = editor.ui.view.editableView.element!;
		editor.editing.forceRender();

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			const end = findLastTextPosition(paragraph)!;
			writer.setSelection(end);
		});
		editor.editing.forceRender();

		const readTextNode = () => editable.querySelector('p')!.firstChild as Text;
		let caret = readTextNode().data.length;

		for (let i = 0; i < 3; i++) {
			const textNode = readTextNode();
			setDomCaret(textNode, caret);
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'deleteContentBackward',
				targetRange: { start: caret, end: caret, textNode },
			});
			caret = (paragraph.getChild(0) as model.Text).data.length;
		}

		expect((paragraph.getChild(0) as model.Text).data).toBe('Hello wor');

		// Simulate stale full-block model selection (post-delete DOM→model desync).
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});
		expect(editor.model.selection.isCollapsed).toBe(false);

		const textNode = readTextNode();
		setDomCaret(textNode, caret);
		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'd',
			targetRange: { start: caret, end: caret, textNode },
		});

		expect(editor.model.selection.isCollapsed).toBe(true);
		expect((paragraph.getChild(0) as model.Text).data).toBe('Hello word');
		expect(editor.getData()).toContain('Hello word');
		expect(editor.getData()).not.toBe('<p>d</p>');
	});
});
