// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 28839 / tinymce#7359 exact probe', () => {
	it('normalizes unitless four-value border-width before merging table cell border styles', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="border-width: 1 1 1 1; border-color: #000000; border-style: solid"><p>Cell</p></td></tr></table>',
		);

		const data = editor.getData();
		expect(data).toContain('<td style="border:1px solid #000000"><p>Cell</p></td>');
		expect(data).not.toContain('border:1 solid #000000');
		await editor.destroy();
	});
});
