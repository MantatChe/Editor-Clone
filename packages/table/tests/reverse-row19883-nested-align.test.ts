// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16189 / reference-editor#19883', () => {
	it('keeps td[align=right] as table-cell alignment for a nested table', async () => {
		const editor = await TestEditor.create();
		try {
			editor.setData(
				'<table><tr><td align="right" style="width:400px"><table style="width:200px;border:1px solid black"><tr><td>a</td></tr></table></td></tr></table>',
			);

			expect(editor.getData()).toBe(
				'<table><tr><td align="right" style="width:400px"><p></p><table style="width:200px;border:1px solid black"><tr><td><p>a</p></td></tr></table></td></tr></table>',
			);
		} finally {
			await editor.destroy();
		}
	});
});
