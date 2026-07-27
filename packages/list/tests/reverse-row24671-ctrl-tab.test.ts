// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LIST_INDENT_ATTRIBUTE } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 24671 / tinymce#1894 list Ctrl+Tab handling', () => {
	it('does not indent a list item or cancel the browser shortcut when Ctrl+Tab is pressed', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A</li><li>B</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));
		const beforeIndent = second.getAttribute(LIST_INDENT_ATTRIBUTE);

		const event = new KeyboardEvent('keydown', {
			key: 'Tab',
			ctrlKey: true,
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(false);
		expect(second.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(beforeIndent);
		expect(editor.getData()).toBe('<ul><li>A</li><li>B</li></ul>');
		await editor.destroy();
	});
});
