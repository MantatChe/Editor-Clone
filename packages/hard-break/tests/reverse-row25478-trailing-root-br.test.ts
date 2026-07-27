// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { HardBreak, TestEditor } from './_helpers.js';

describe('reverse row 25478 / tinymce#2716 trailing root br', () => {
	it('preserves an explicit trailing root <br> after a block template load', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HardBreak]);

		editor.setData('<div>template</div><br>');

		expect(editor.getData()).toBe('<p>template<br></p>');
		await editor.destroy();
	});
});
