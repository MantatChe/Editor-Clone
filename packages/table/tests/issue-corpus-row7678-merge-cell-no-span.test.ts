// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7678 / reference-editor#6260', () => {
	it('does not leave an inline span when merging into an already merged table cell', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td><td><p>C</p></td></tr></table>');

		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		editor.execute('mergeTableCells');
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 2 });
		editor.execute('mergeTableCells');

		const data = editor.getData();
		expect(data).toBe('<table><tr><td><p>A</p><p>B</p><p>C</p></td></tr></table><p></p>');
		expect(data).not.toContain('display:inline-block');

		await editor.destroy();
	});
});
