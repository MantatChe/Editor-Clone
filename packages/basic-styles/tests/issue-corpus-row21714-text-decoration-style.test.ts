// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { StrikethroughEditing } from '../src/index.js';
import { UnderlineEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21714 / quill#2585', () => {
	it('converts text-decoration styles to underline and strikethrough marks', async () => {
		const editor = await TestEditor.create({
			initialData:
				'<p><span style="text-decoration: underline">Under</span> <span style="text-decoration: line-through">Strike</span></p>',
		}, [Paragraph, UnderlineEditing, StrikethroughEditing]);

		expect(editor.getData()).toBe('<p><u>Under</u> <s>Strike</s></p>');
		await editor.destroy();
	});
});
