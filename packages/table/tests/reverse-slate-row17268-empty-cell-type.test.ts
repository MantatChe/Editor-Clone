// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../../typing/src/index.js';
import { Table } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse Slate row 17268 / slate#1571', () => {
	it('inserts text into an empty table cell', async () => {
		const editor = await TestEditor.create({ initialData: '<table><tr><td><p></p></td></tr></table>' }, [
			Paragraph,
			Table,
			Typing,
		]);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const event = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'value',
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<table><tr><td><p>value</p></td></tr></table>');
		await editor.destroy();
	});
});
