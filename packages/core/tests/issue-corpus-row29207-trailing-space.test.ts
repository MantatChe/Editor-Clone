import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29207 / tinymce#8346', () => {
	it('preserves a trailing space in paragraph data', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>value </p>');

		expect(editor.getData()).toBe('<p>value </p>');

		await editor.destroy();
	});
});
