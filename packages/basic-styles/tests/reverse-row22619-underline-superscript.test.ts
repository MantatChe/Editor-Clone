// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ParagraphEditing, SuperscriptEditing, TestEditor, UnderlineEditing } from './_helpers.js';

describe('reverse row 22619 / slab/quill#3665 underline baseline with superscript', () => {
	it('keeps a continuous underline wrapper outside a superscript inside the same underlined run', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing, SuperscriptEditing]);

		editor.setData('<p><u>H<sup>2</sup>O</u></p>');

		expect(editor.getData()).toBe('<p><u>H<sup>2</sup>O</u></p>');
		await editor.destroy();
	});
});
