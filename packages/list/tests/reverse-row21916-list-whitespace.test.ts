// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 21916 / slab/quill#2811 whitespace between ul and li', () => {
	it('ignores whitespace-only text directly inside a list container instead of creating an empty list item', async () => {
		const editor = await TestEditor.create();

		editor.setData('<ul> <li>item</li></ul><ol>\n\t<li>one</li></ol>');

		expect(editor.getData()).toBe('<ul><li>item</li></ul><ol><li>one</li></ol>');
		await editor.destroy();
	});
});
