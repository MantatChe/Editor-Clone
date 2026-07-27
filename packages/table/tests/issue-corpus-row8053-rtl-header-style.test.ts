// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 8053 / reference-editor#6638', () => {
	it('includes a direction-aware header alignment rule in table content styles', async () => {
		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles');

		expect(style?.textContent).toContain('.editor-table:dir(rtl) th');
		expect(style?.textContent).toContain('text-align: right');
		await editor.destroy();
	});
});
