// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28908 / tinymce#7913', () => {
	it('serializes a video media embed without throwing', async () => {
		const editor = await TestEditor.create();
		editor.setData('<figure class="media"><oembed url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></oembed></figure>');
		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});
});
