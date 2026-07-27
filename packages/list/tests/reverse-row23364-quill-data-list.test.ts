// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 23364 / slab/quill#4810 data-list bullet list import', () => {
	it('honors data-list="bullet" on Quill 2 OL list items instead of forcing ordered output', async () => {
		const editor = await TestEditor.create();

		editor.setData('<ol><li data-list="bullet">Alpha</li><li data-list="bullet">Beta</li></ol>');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstItem = list.getChild(0) as model.Element;
		expect(firstItem.getAttribute('listType')).toBe('bulleted');
		expect(editor.getData()).toBe('<ul><li>Alpha</li><li>Beta</li></ul>');
		await editor.destroy();
	});
});
