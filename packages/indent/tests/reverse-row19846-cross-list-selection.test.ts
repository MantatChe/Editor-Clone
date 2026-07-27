// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List, LIST_INDENT_ATTRIBUTE } from '../../list/src/index.js';
import { TestEditor, Indent } from './_helpers.js';

describe('issue corpus row 16170 / reference-editor#19846', () => {
	it('does not merge adjacent ordered and unordered lists on a cross-list selection', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Indent]);
		try {
			editor.setData('<ol><li>Upper one</li><li>Upper two</li></ol><ul><li>Lower one</li><li>Lower two</li></ul>');
			const root = editor.model.getRoot('main')!;
			const upperList = root.getChild(0) as model.Element;
			const lowerList = root.getChild(1) as model.Element;
			const upperLast = upperList.getChild(1) as model.Element;
			const lowerFirst = lowerList.getChild(0) as model.Element;

			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(writer.createPositionAt(upperLast, 0), writer.createPositionAt(lowerFirst, 'end')),
				);
			});
			editor.execute('indent');

			expect(upperLast.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(1);
			expect(lowerFirst.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
			expect(editor.getData()).toContain('<ol><li>Upper one<ol><li>Upper two</li></ol></li></ol>');
			expect(editor.getData()).toContain('<ul><li>Lower one</li><li>Lower two</li></ul>');
		} finally {
			await editor.destroy();
		}
	});
});
