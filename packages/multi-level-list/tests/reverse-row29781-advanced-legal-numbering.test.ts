// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LIST_MODEL } from '@editor-clone/list';
import { TestEditor } from './_helpers.js';

describe('row 29781 / tinymce#9805 advanced legal numbering', () => {
	it('pressing Tab on the second ordered-list item produces a hierarchical marker', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>One</li><li>Two</li><li>Three</li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 0)));
		editor.execute('legalList');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));

		const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', tab);

		expect(tab.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			'<ol class="legal-list" data-editor-clone-legal-list="true"><li data-editor-clone-list-number="1">One<ol class="editor-legal-list-level" data-editor-clone-legal-list-level="true"><li data-editor-clone-list-number="1.1">Two</li></ol></li><li data-editor-clone-list-number="2">Three</li></ol>',
		);
		await editor.destroy();
	});

	it.each([
		['decimal', '1.2.3'],
		['lower-roman', 'i.ii.iii'],
		['lower-latin', 'a.b.c'],
	] as const)('renders every legal-number path segment using %s markers', async (style, expectedMarker) => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ol><li>Root<ol><li>Skip</li><li>Second<ol><li>Skip</li><li>Skip</li><li>Third</li></ol></li></ol></li></ol>',
		);
		const rootList = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const rootItem = rootList.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(rootItem, 0)));
		editor.execute('listStyle', { value: style });
		editor.execute('legalList');

		const nestedList = [...rootItem.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const secondItem = nestedList.getChild(1) as model.Element;
		const thirdLevelList = [...secondItem.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const thirdItem = thirdLevelList.getChild(2) as model.Element;
		const viewThirdItem = editor.editing.mapper.toViewElement(thirdItem);

		expect(viewThirdItem?.getAttribute('data-editor-clone-list-number')).toBe(expectedMarker);
		expect(editor.getData()).toContain(`data-editor-clone-list-number="${expectedMarker}"`);
		await editor.destroy();
	});
});
