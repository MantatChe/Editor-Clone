// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 19512 / reference-editor#19512', () => {
	it('does not crash while downcasting a styled table', async () => {
		const editor = await TestEditor.create();

		let output = '';
		expect(() => {
			editor.setData(
				'<figure class="table" style="width:700px"><table style="border-style:solid"><tr><td>Cell</td></tr></table></figure>',
			);
			output = editor.getData();
		}).not.toThrow();

		expect(output).toContain('<table');
		await editor.destroy();
	});
});
