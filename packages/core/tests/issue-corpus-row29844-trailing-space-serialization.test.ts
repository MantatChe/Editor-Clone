// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29844 / tinymce#9977 trailing paragraph whitespace', () => {
	it('retains a trailing paragraph space in serialized editor data', async () => {
		const editor = await TestEditor.create({ plugins: [Paragraph] });
		editor.setData('<p>text </p>');

		expect(editor.getData()).toContain('text');
		expect(editor.getData()).toMatch(/text(?: |&nbsp;|&#160;|\\u00a0)/u);
		await editor.destroy();
	});
});
