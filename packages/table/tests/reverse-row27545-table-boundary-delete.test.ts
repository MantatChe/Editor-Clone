// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../../typing/dist/index.js';
import { TABLE, Table } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function dispatchKey(editor: TestEditor, key: string): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true });
	editor.editing.view.fire('keydown', event);
	return event;
}

function dispatchBeforeInput(editor: TestEditor, inputType: string): InputEvent {
	const event = new InputEvent('beforeinput', { inputType, cancelable: true, bubbles: true });
	editor.editing.view.fire('beforeinput', event);
	return event;
}

function hasTable(editor: TestEditor): boolean {
	const root = editor.model.getRoot('main')!;
	return [...root.getChildren()].some(child => child instanceof model.Element && child.name === TABLE);
}

describe('reverse row 27545 / tinymce#5043 table boundary delete', () => {
	it('Backspace at the end boundary of a table removes the table object', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<table><tr><td><p>A</p></td></tr></table>' },
			[Paragraph, Table, Typing],
		);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(root, 1)));

		dispatchKey(editor, 'Backspace');
		dispatchBeforeInput(editor, 'deleteContentBackward');

		expect(hasTable(editor)).toBe(false);
		await editor.destroy();
	});

	it('Delete at the start boundary of a table removes the table object', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<table><tr><td><p>A</p></td></tr></table>' },
			[Paragraph, Table, Typing],
		);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(root, 0)));

		dispatchKey(editor, 'Delete');
		dispatchBeforeInput(editor, 'deleteContentForward');

		expect(hasTable(editor)).toBe(false);
		await editor.destroy();
	});
});
