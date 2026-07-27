// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Heading } from '@editor-clone/heading';
import { List, LIST_INDENT_ATTRIBUTE } from '../../list/src/index.js';
import { TestEditor, Indent } from './_helpers.js';

describe('issue corpus row 16175 / reference-editor#19854', () => {
	it.each([['list-to-heading', false], ['heading-to-list', true]])(
		'collects every indentable block when the selection starts %s',
		async (_direction, reverse) => {
			const editor = await TestEditor.create({}, [Paragraph, Heading, List, Indent]);
			try {
				editor.setData('<ol><li>First</li><li>Second</li></ol><p>Paragraph</p><h2>Heading</h2>');
				const root = editor.model.getRoot('main')!;
				const list = root.getChild(0) as model.Element;
				const secondItem = list.getChild(1) as model.Element;
				const paragraph = root.getChild(1) as model.Element;
				const heading = root.getChild(2) as model.Element;
				editor.model.change(writer => {
					const start = writer.createPositionAt(secondItem, 0);
					const end = writer.createPositionAt(heading, 'end');
					writer.setSelection(reverse ? writer.createRange(end, start) : writer.createRange(start, end));
				});
				editor.execute('indent');

				expect(secondItem.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(1);
				expect(paragraph.getAttribute('indent')).toBe(1);
				expect(heading.getAttribute('indent')).toBe(1);
				expect(editor.getData()).toContain('<p style="margin-left:40px">Paragraph</p>');
				expect(editor.getData()).toContain('<h2 style="margin-left:40px">Heading</h2>');
			} finally {
				await editor.destroy();
			}
		},
	);
});
