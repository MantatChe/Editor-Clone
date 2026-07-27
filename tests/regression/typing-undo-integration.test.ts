// SPDX-License-Identifier: MIT

import { describe, expect, it, afterEach, vi } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('typing → undo integration', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		vi.unstubAllGlobals();
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('enables undo after beforeinput insertText and reverts model + view', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p></p>' });

		const editable = editor.ui.view.editableView.element!;
		dispatchInputEvent(editable, 'beforeinput', { inputType: 'insertText', data: 'a' });

		expect(editor.getData()).toContain('a');
		expect(editable.textContent).toContain('a');

		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.commands.get('undo')!.isEnabled).toBe(true);

		editor.execute('undo');
		expect(editor.getData()).not.toContain('a');
		expect(editable.textContent ?? '').not.toContain('a');

		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.commands.get('redo')!.isEnabled).toBe(true);

		editor.execute('redo');
		expect(editor.getData()).toContain('a');
		expect(editable.textContent).toContain('a');
	});

	it('undoes typed character via Cmd+Z keystroke on Mac', async () => {
		vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });

		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p></p>' });

		const editable = editor.ui.view.editableView.element!;
		dispatchInputEvent(editable, 'beforeinput', { inputType: 'insertText', data: 'z' });
		expect(editable.textContent).toContain('z');

		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.commands.get('undo')!.isEnabled).toBe(true);

		editable.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: 'z',
				code: 'KeyZ',
				metaKey: true,
				bubbles: true,
				cancelable: true,
			}),
		);

		expect(editor.getData()).not.toContain('z');
		expect(editable.textContent ?? '').not.toContain('z');
	});

	it('restores the caret after undoing an interior typed character', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>ab</p>' });

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const textNode = editable.querySelector('p')!.firstChild as Text;

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
		});
		editor.editing.forceRender();

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'X',
			targetRange: { start: 1, end: 1, textNode },
		});
		expect(editor.getData()).toBe('<p>aXb</p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(2);

		await new Promise<void>(resolve => queueMicrotask(resolve));
		editor.execute('undo');

		expect(editor.getData()).toBe('<p>ab</p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(1);
		expect(window.getSelection()!.focusOffset).toBe(1);
	});

	it('restores the caret after undoing Backspace', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>abc</p>' });

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		let textNode = editable.querySelector('p')!.firstChild as Text;

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});
		editor.editing.forceRender();

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'deleteContentBackward',
			targetRange: { start: 2, end: 2, textNode },
		});
		expect(editor.getData()).toBe('<p>ac</p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(1);

		await new Promise<void>(resolve => queueMicrotask(resolve));
		editor.execute('undo');
		textNode = editable.querySelector('p')!.firstChild as Text;

		expect(editor.getData()).toBe('<p>abc</p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(2);
		expect(window.getSelection()!.focusNode).toBe(textNode);
		expect(window.getSelection()!.focusOffset).toBe(2);
	});
});
