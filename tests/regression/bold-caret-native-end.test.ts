// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('P0-S12 regression — native caret follows trailing bold text', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('keeps DOM and model caret at the end after bolding a selection and typing space+x', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p>hi</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editable.focus();

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(paragraph, 0),
					writer.createPositionAt(paragraph, paragraph.maxOffset),
				),
			);
		});
		editor.execute('bold');

		let strongText = editable.querySelector('strong')!.firstChild as Text;
		expect(strongText.data).toBe('hi');
		expect(window.getSelection()!.focusNode).toBe(strongText);
		expect(window.getSelection()!.focusOffset).toBe(2);

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: ' ',
			targetRange: {
				start: strongText.data.length,
				end: strongText.data.length,
				textNode: strongText,
			},
		});

		strongText = editable.querySelector('strong')!.firstChild as Text;
		expect(strongText.data).toBe('hi ');
		expect(window.getSelection()!.focusNode).toBe(strongText);
		expect(window.getSelection()!.focusOffset).toBe(3);

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'x',
			targetRange: {
				start: strongText.data.length,
				end: strongText.data.length,
				textNode: strongText,
			},
		});

		strongText = editable.querySelector('strong')!.firstChild as Text;
		expect(editor.getData()).toBe('<p><strong>hi x</strong></p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(4);
		expect(window.getSelection()!.focusNode).toBe(strongText);
		expect(window.getSelection()!.focusOffset).toBe(4);
	});
});
