// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 8324 / reference-editor#7353', () => {
	it('resets table-cell paragraph margins and spaces consecutive paragraphs', async () => {
		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles');

		expect(style?.textContent).toContain('.editor-table-cell > p {\n\tmargin: 0;');
		expect(style?.textContent).toContain('.editor-table-cell > p + p {\n\tmargin-top: 1em;');
		await editor.destroy();
	});
});
