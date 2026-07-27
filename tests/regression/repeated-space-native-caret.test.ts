// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('P0-S12 regression — native caret tracks model after repeated spaces', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('writes the DOM caret forward after each interior space', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>helloworld</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const textNode = editable.querySelector('p')!.firstChild as Text;

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 5));
		});
		editor.editing.forceRender();

		for (let i = 0; i < 4; i++) {
			const modelCaret = editor.model.selection.getFirstPosition()!.offset;
			const native = window.getSelection()!;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ' ',
				targetRange: {
					start: native.focusOffset,
					end: native.focusOffset,
					textNode,
				},
			});
			await new Promise<void>(resolve => queueMicrotask(() => resolve()));

			expect(editor.model.selection.getFirstPosition()!.offset).toBe(modelCaret + 1);
			expect(native.focusOffset).toBe(modelCaret + 1);
		}
	});

	it('writes the DOM caret forward after each trailing space (rAF paint)', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const textNode = editable.querySelector('p')!.firstChild as Text;

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});
		editor.editing.forceRender();

		const awaitPaint = () =>
			new Promise<void>(resolve => {
				if (typeof requestAnimationFrame === 'function') {
					requestAnimationFrame(() => resolve());
				} else {
					resolve();
				}
			});

		for (let i = 0; i < 5; i++) {
			const modelCaret = editor.model.selection.getFirstPosition()!.offset;
			const native = window.getSelection()!;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ' ',
				targetRange: { start: modelCaret, end: modelCaret, textNode },
			});
			dispatchInputEvent(editable, 'input', {
				inputType: 'insertText',
				data: ' ',
			});
			await awaitPaint();

			expect(editor.model.selection.getFirstPosition()!.offset).toBe(modelCaret + 1);
			expect(native.focusOffset).toBe(modelCaret + 1);
		}
	});

	it('keeps the caret inside a visible trailing-space run before inserting another space', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>hi   </p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const textNode = editable.querySelector('p')!.firstChild as Text;
		const insideSpaceRun = 3;

		expect(getComputedStyle(editable).whiteSpace).toBe('pre-wrap');

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, insideSpaceRun));
		});
		editor.editing.forceRender();
		window.getSelection()!.setBaseAndExtent(textNode, insideSpaceRun, textNode, insideSpaceRun);

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: ' ',
			targetRange: { start: insideSpaceRun, end: insideSpaceRun, textNode },
		});

		expect(editor.getData()).toBe('<p>hi    </p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(insideSpaceRun + 1);
		expect(window.getSelection()!.focusOffset).toBe(insideSpaceRun + 1);
	});
});
