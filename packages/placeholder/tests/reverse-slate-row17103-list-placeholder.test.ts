// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { List } from '../../list/dist/index.js';
import { Paragraph } from '../../paragraph/dist/index.js';
import { PLACEHOLDER_VIEW_ATTRIBUTE, Placeholder } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse Slate row 17103 / slate#1259', () => {
	it('does not project the paragraph placeholder into list items', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<ul><li></li><li>item</li></ul><p></p>',
				placeholder: 'Type here…',
			},
			[Paragraph, List, Placeholder],
		);
		const root = editor.model.getRoot('main')!;
		const list = root.getChild(0) as model.Element;
		const emptyItem = list.getChild(0) as model.Element;
		const itemWithContent = list.getChild(1) as model.Element;
		const paragraph = root.getChild(1) as model.Element;

		expect(
			editor.editing.mapper.toViewElement(emptyItem)?.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE),
		).toBeUndefined();
		expect(
			editor.editing.mapper.toViewElement(itemWithContent)?.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE),
		).toBeUndefined();
		expect(editor.editing.mapper.toViewElement(paragraph)?.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe(
			'Type here…',
		);
		await editor.destroy();
	});
});
