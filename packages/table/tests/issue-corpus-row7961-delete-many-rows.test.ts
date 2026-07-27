// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7961 / reference-editor#6544', () => {
	it('deletes eight selected rows from a seven-column table without crashing', async () => {
		const editor = await TestEditor.create();
		const rows = Array.from({ length: 8 }, (_, row) =>
			`<tr>${Array.from({ length: 7 }, (_, column) => `<td><p>${row}:${column}</p></td>`).join('')}</tr>`,
		).join('');
		editor.setData(`<table>${rows}</table>`);

		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 7, toColumn: 6 });
		expect(() => editor.execute('deleteTableRow')).not.toThrow();
		expect(editor.getData()).not.toMatch(/<tr>\s*<\/tr>/);

		await editor.destroy();
	});
});
