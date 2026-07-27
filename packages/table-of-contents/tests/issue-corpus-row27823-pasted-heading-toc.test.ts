// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { TABLE_OF_CONTENTS_COMMAND, TABLE_OF_CONTENTS_MODEL, TableOfContentsEditing } from '../src/index.js';
import { TestEditor, TestHeadings } from './_helpers.js';

describe('issue corpus row 27823 / tinymce#5345', () => {
	it('keeps pasted heading text intact in the generated table of contents', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContentsEditing]);
		editor.setData('<h1>foo "> bar</h1><p>Body</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(root.getChild(1) as model.Element, 0)));
		editor.execute(TABLE_OF_CONTENTS_COMMAND);
		const toc = [...root.getChildren()].find(child => child instanceof model.Element && child.name === TABLE_OF_CONTENTS_MODEL);
		expect(toc).toBeTruthy();
		const nav = editor.getData().match(/<nav class="table-of-contents"[\s\S]*?<\/nav>/)?.[0] ?? '';
		expect(nav).toContain('foo "&gt; bar');
		await editor.destroy();
	});
});
