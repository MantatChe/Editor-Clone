// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Heading } from '@editor-clone/heading';
import { List } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21723 / quill#2595', () => {
	it('does not add empty paragraphs before pasted headings or lists', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Heading, List, Clipboard]);
		editor.data.insertHtml('<h2>Heading</h2><ol><li>One</li></ol>');

		expect(editor.getData()).toBe('<h2>Heading</h2><ol><li>One</li></ol>');
		expect(editor.getData()).not.toMatch(/^<p><\/p>/);
		await editor.destroy();
	});
});
