// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 23237 / slab/quill#4617 nested-list whitespace paste', () => {
	it('ignores formatting whitespace between nested list tags instead of turning it into list items', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ol>\n' +
				'  <li>parent\n' +
				'    <ol>\n' +
				'      <li>child</li>\n' +
				'    </ol>\n' +
				'  </li>\n' +
				'  <li>sibling</li>\n' +
				'</ol>',
		);

		expect(editor.getData()).toBe('<ol><li><p>parent</p><ol><li>child</li></ol></li><li>sibling</li></ol>');
		await editor.destroy();
	});
});
