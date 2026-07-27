// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LINK_HREF } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28538 / tinymce#6711', () => {
	it('collapses the selection behind newly linked text', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Before text after</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRange(
			writer.createPositionAt(paragraph, 7),
			writer.createPositionAt(paragraph, 11),
		)));
		editor.execute('link', { href: 'https://example.test' });
		const selection = editor.model.selection;
		expect(selection.isCollapsed).toBe(true);
		expect(selection.getFirstPosition()?.offset).toBe(11);
		expect(editor.getData()).toContain('<a href="https://example.test" target="_blank" rel="noopener noreferrer">text</a>');
		expect(selection.getAttribute(LINK_HREF)).toBeUndefined();
		await editor.destroy();
	});
});
