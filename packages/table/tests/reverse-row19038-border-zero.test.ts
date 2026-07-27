// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 19038', () => {
	it('converts legacy table border="0" to a data border:none style', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table border="0"><tr><td><p>A</p></td></tr></table>');

		expect(editor.getData()).toContain('<table style="border:none"><tr>');
		await editor.destroy();
	});
});
