// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('P0-S12 regression — repeated space at interior caret', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('advances the caret on every interior space insertion', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>helloworld</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const textNode = editable.querySelector('p')!.firstChild as Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 5));
		});
		editor.editing.forceRender();

		for (let i = 0; i < 6; i++) {
			const caret = editor.model.selection.getFirstPosition()!.offset;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ' ',
				targetRange: { start: caret - 5, end: caret - 5, textNode },
			});
			dispatchInputEvent(editable, 'input', {
				inputType: 'insertText',
				data: ' ',
			});
			expect(editor.model.selection.getFirstPosition()!.offset).toBe(caret + 1);
		}

		expect(editor.getData()).toBe('<p>hello      world</p>');
	});

	it('does not rewind the caret when getTargetRanges lags native selection', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>helloworld</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const textNode = editable.querySelector('p')!.firstChild as Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 5));
		});
		editor.editing.forceRender();

		for (let i = 0; i < 2; i++) {
			const caret = editor.model.selection.getFirstPosition()!.offset;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ' ',
				targetRange: { start: caret - 5, end: caret - 5, textNode },
			});
			dispatchInputEvent(editable, 'input', {
				inputType: 'insertText',
				data: ' ',
			});
		}

		const modelCaret = editor.model.selection.getFirstPosition()!.offset;
		expect(modelCaret).toBe(7);

		const native = window.getSelection()!;
		const liveRange = document.createRange();
		liveRange.setStart(textNode, modelCaret - 5);
		liveRange.collapse(true);
		native.removeAllRanges();
		native.addRange(liveRange);

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: ' ',
			targetRange: { start: modelCaret - 6, end: modelCaret - 6, textNode },
		});
		dispatchInputEvent(editable, 'input', {
			inputType: 'insertText',
			data: ' ',
		});

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(8);
		expect(editor.getData()).toBe('<p>hello   world</p>');
	});

	it('advances the caret on every trailing space insertion', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>helloworld</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const textNode = editable.querySelector('p')!.firstChild as Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 10));
		});
		editor.editing.forceRender();

		for (let i = 0; i < 4; i++) {
			const caret = editor.model.selection.getFirstPosition()!.offset;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ' ',
				targetRange: { start: caret - 5, end: caret - 5, textNode },
			});
			dispatchInputEvent(editable, 'input', {
				inputType: 'insertText',
				data: ' ',
			});
			expect(editor.model.selection.getFirstPosition()!.offset).toBe(caret + 1);
		}

		expect(editor.getData()).toBe('<p>helloworld    </p>');
	});
});
