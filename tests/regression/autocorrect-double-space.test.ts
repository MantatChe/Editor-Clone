// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

/**
 * macOS / iOS fire `insertText` with `data === '. '` and a 1-unit
 * `getTargetRanges()` covering the prior space when the user types two
 * spaces in a row (period autocorrect). The 1-unit highlight collapse used
 * to drop the target and insert ". " AFTER the prior space (yielding "x . "
 * instead of "x. "). Keep the expanded range when `data.length !== 1` so
 * the genuine replacement runs.
 *
 * @see https://www.w3.org/TR/input-events-2/#interface-InputEvent-Attributes
 */
describe('P0-S12 regression — macOS double-space autocorrect', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('replaces the trailing space with ". " when autocorrect is explicitly enabled', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>hi </p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		editable.setAttribute('autocorrect', 'on');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		const text = editable.querySelector('p')!.firstChild as Text;
		const lastSpaceStart = text.data.length - 1;
		const lastSpaceEnd = text.data.length;

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: '. ',
			targetRange: { start: lastSpaceStart, end: lastSpaceEnd, textNode: text },
		});

		expect(editor.getData()).toBe('<p>hi. </p>');
	});

	it('treats browser double-space autocorrect as a plain space when autocorrect is off', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>hi </p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		expect(editable.getAttribute('autocorrect')).toBe('off');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		const text = editable.querySelector('p')!.firstChild as Text;
		const lastSpaceStart = text.data.length - 1;
		const lastSpaceEnd = text.data.length;

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: '. ',
			targetRange: { start: lastSpaceStart, end: lastSpaceEnd, textNode: text },
		});

		expect(editor.getData()).toBe('<p>hi  </p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(4);
	});

	it('also neutralizes full-width period autocorrect when autocorrect is off', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>hi </p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		const text = editable.querySelector('p')!.firstChild as Text;
		const lastSpaceStart = text.data.length - 1;
		const lastSpaceEnd = text.data.length;

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: '。',
			targetRange: { start: lastSpaceStart, end: lastSpaceEnd, textNode: text },
		});

		expect(editor.getData()).toBe('<p>hi  </p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(4);
	});

	it('still collapses a 1-unit highlight when data is a single code unit', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>abc</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		const text = editable.querySelector('p')!.firstChild as Text;

		// IME phantom 1-unit highlight at the caret while inserting a plain
		// single character: collapse and append (do not replace 'c').
		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'd',
			targetRange: { start: 2, end: 3, textNode: text },
		});

		expect(editor.getData()).toBe('<p>abcd</p>');
	});
});
