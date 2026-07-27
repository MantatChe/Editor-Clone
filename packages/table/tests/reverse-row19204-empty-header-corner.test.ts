// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 19204 / reference-editor#19204', () => {
	it('serializes an empty corner cell as td when both header axes are present', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><th></th><th>Column</th></tr><tr><th>Row</th><td>Value</td></tr></table>');

		const data = editor.getData();
		expect(data).toContain('<tr><td><p></p></td><th scope="col"><p>Column</p></th></tr>');
		expect(data).not.toContain('<tr><th scope="col"><p></p></th>');
		await editor.destroy();
	});
});
