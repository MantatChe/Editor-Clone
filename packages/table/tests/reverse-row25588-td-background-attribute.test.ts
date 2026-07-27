// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 25588 / tinymce#2840: td background attribute', () => {
	it('preserves the legacy td background URL attribute used by Outlook email markup', async () => {
		const editor = await TestEditor.create();
		const background = 'http://assets-cdn.github.com/images/modules/open_graph/github-mark.png';

		editor.setData(
			'<table><tbody><tr>' +
				`<td width="1200" height="630" align="center" background="${ background }"><p>A</p></td>` +
			'</tr></tbody></table>',
		);

		const data = editor.getData();
		expect(data).toContain(`background="${ background }"`);
		expect(data).toContain('<td');
		expect(data).toContain('<p>A</p>');

		await editor.destroy();
	});

	it('does not preserve unsafe legacy td background protocols', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<table><tbody><tr>' +
				'<td background="javascript:alert(1)"><p>A</p></td>' +
			'</tr></tbody></table>',
		);

		expect(editor.getData()).not.toContain('background=');
		expect(editor.getData()).toContain('<p>A</p>');

		await editor.destroy();
	});
});
