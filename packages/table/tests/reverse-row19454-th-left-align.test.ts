// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 19454 / reference-editor#19454', () => {
	it('emits an explicit left alignment for header cells', async () => {
		document.getElementById('editor-clone-table-content-styles')?.remove();
		const editor = await TestEditor.create();
		const style = document.getElementById('editor-clone-table-content-styles')?.textContent ?? '';

		expect(style).toMatch(/\.editor-table\s+th\s*\{[^}]*text-align:\s*left/i);
		await editor.destroy();
	});
});
