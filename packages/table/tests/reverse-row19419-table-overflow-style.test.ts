// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 19419 / reference-editor#19419', () => {
	it('does not inject overflow hidden into table content styles', async () => {
		document.getElementById('editor-clone-table-content-styles')?.remove();
		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles')?.textContent ?? '';

		expect(style).not.toMatch(/overflow\s*:\s*hidden/i);
		expect(style).not.toMatch(/overflow-[xy]\s*:\s*hidden/i);
		await editor.destroy();
	});
});
