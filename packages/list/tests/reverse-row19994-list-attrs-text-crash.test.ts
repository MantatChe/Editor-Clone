// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '@editor-clone/typing';
import { LIST_INDENT_ATTRIBUTE, LIST_TYPE_ATTRIBUTE } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19994 / reference-editor#19994', () => {
	it('does not crash when an integrator allows arbitrary attributes on text in a list item', async () => {
		const editor = await TestEditor.create();
		editor.model.schema.addAttributeCheck(context => {
			if (context.itemName === '$text') return true;
		});
		editor.setData('<ul><li>before</li></ul>');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, item.maxOffset)));
		expect(() =>
			editor.model.change(writer => {
				insertTextAtSelection(writer, editor.model.selection, ' after');
			}),
		).not.toThrow();
		expect(editor.getData()).toBe('<ul><li>before after</li></ul>');
		const text = item.getChild(0) as model.Text;
		expect(text.hasAttribute(LIST_TYPE_ATTRIBUTE)).toBe(false);
		expect(text.hasAttribute(LIST_INDENT_ATTRIBUTE)).toBe(false);

		await editor.destroy();
	});
});
