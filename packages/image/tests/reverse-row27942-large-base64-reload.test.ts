// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 27942 / tinymce#5557 large base64 image reload', () => {
	it('loads and serializes saved HTML containing a 2.5MB base64 image data URL', async () => {
		const editor = await TestEditor.create();
		const largeBase64 = `data:image/png;base64,${'A'.repeat(2_500_000)}`;

		editor.setData(`<figure class="image"><img src="${largeBase64}" alt="large"></figure>`);

		const data = editor.getData();
		expect(data.length).toBeGreaterThan(2_500_000);
		expect(data).toContain(largeBase64);
		await editor.destroy();
	});
});
