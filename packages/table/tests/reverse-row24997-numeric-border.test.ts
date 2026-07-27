// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 24997 / tinymce#2220 numeric table border shorthand', () => {
	it('treats a plain numeric table border value as a visible pixel border', async () => {
		const editor = await TestEditor.create();
		editor.execute('insertTable', { rows: 1, columns: 1 });
		editor.execute('tableProperties', { border: '3' });

		expect(editor.getData()).toContain('<table style="border:3px solid black">');
		expect(editor.getData()).not.toContain('border:3"');
		await editor.destroy();
	});

	it('applies the same visible-border shorthand to cell property dialogs', async () => {
		const editor = await TestEditor.create();
		editor.execute('insertTable', { rows: 1, columns: 1 });
		editor.execute('cellProperties', { border: '2' });

		expect(editor.getData()).toContain('<td style="border:2px solid black">');
		expect(editor.getData()).not.toContain('border:2"');
		await editor.destroy();
	});
});
