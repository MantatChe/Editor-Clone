// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus row 15054 / reference-editor#17441', () => {
	it('keeps an explicit figure resize width ahead of the inner image width', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image" style="width:5.15%"><img src="${PNG}" style="width:100%" alt="pixel"></figure>`,
		);

		expect(editor.getData()).toContain('style="width:5.15%"');
		expect(editor.getData()).not.toContain('style="width:100%"');
		await editor.destroy();
	});
});
