// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

function fireEnter(editor: TestEditor): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
	editor.editing.view.fire('keydown', event);
	return event;
}

describe('reverse row 24639 / tinymce#1141: blank list items at item start', () => {
	it('does not throw or accumulate multiple blank list items when Enter is pressed at the start of the second item', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>First</li><li>Second</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 0)));

		expect(() => fireEnter(editor)).not.toThrow();
		expect(() => fireEnter(editor)).not.toThrow();
		expect(() => fireEnter(editor)).not.toThrow();

		const data = editor.getData();
		expect(data).toContain('First');
		expect(data).toContain('Second');
		expect(data).not.toContain('<li></li><li></li>');
		await editor.destroy();
	});
});
