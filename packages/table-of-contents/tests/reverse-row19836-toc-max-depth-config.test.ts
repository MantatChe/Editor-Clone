// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { TABLE_OF_CONTENTS_MODEL, TableOfContentsEditing } from '../src/index.js';
import { TestEditor, TestHeadings } from './_helpers.js';

describe('issue corpus row 16166 / reference-editor#19836', () => {
	it('uses the configured maximum heading depth when inserting a TOC', async () => {
		const editor = await TestEditor.create(
			{ tableOfContents: { maxHeadingLevel: 2 } },
			[Paragraph, TestHeadings, TableOfContentsEditing],
		);
		try {
			editor.setData('<h1>Title</h1><h2>Section</h2><h3>Sub</h3><p>Body</p>');
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(root.getChild(3) as model.Element, 0));
			});
			editor.execute('insertTableOfContents');

			const toc = [...root.getChildren()].find(
				child => child instanceof model.Element && child.name === TABLE_OF_CONTENTS_MODEL,
			) as model.Element;
			expect(toc.getAttribute('maxHeadingLevel')).toBe(2);
			const nav = editor.getData().match(/<nav class="table-of-contents"[\s\S]*?<\/nav>/)?.[0] ?? '';
			expect(nav).toContain('Title');
			expect(nav).toContain('Section');
			expect(nav).not.toContain('Sub');
		} finally {
			await editor.destroy();
		}
	});
});
