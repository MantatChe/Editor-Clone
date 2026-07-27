// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 19986 / reference-editor#19986', () => {
	it('keeps the table container at the predictable normal word-break mode', async () => {
		document.getElementById('editor-clone-table-content-styles')?.remove();
		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles');

		expect(style?.textContent).toContain('.editor-table');
		expect(style?.textContent).toContain('word-break: normal');
		await editor.destroy();
	});
});
