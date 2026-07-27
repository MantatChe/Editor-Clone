// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { FontColorEditing } from '@editor-clone/font';
import { Paragraph, TestEditor } from './_helpers.js';

describe('issue corpus row 16133 / reference-editor#19755', () => {
	it('keeps the exact hex channel values across a color round-trip', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FontColorEditing]);
		try {
			editor.setData('<p><span style="color: #FF007D">brand</span></p>');
			expect(editor.getData()).toBe('<p><span style="color: #ff007d">brand</span></p>');

			editor.setData(editor.getData());
			expect(editor.getData()).toBe('<p><span style="color: #ff007d">brand</span></p>');
			expect(editor.getData()).not.toContain('#ff007b');
		} finally {
			await editor.destroy();
		}
	});
});
