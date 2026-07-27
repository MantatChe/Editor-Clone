// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 19401 / reference-editor#19401', () => {
	it('wraps table cell text in a paragraph in data output', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td>Cell</td></tr></table>');

		expect(editor.getData()).toBe('<table><tr><td><p>Cell</p></td></tr></table>');
		await editor.destroy();
	});
});
