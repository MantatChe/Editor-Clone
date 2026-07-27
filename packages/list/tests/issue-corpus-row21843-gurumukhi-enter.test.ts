// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 21843 / quill#2728', () => {
	it('splits a list item after Gurumukhi text without throwing or corrupting the list', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>ਸ਼</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));

		const event = new InputEvent('beforeinput', {
			inputType: 'insertParagraph',
			bubbles: true,
			cancelable: true,
		});
		expect(() => editor.editing.view.fire('beforeinput', event)).not.toThrow();

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<ul><li>ਸ਼</li><li></li></ul>');
		await editor.destroy();
	});
});
