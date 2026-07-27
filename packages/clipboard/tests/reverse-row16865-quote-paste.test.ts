// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16865 / slate#817', () => {
	it('pastes a quoted string without throwing or losing the quote', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);
		try {
			const event = {
				preventDefault: vi.fn(),
				clipboardData: {
					getData: (type: string) => (type === 'text/plain' ? '"hello"' : ''),
				},
			} as unknown as ClipboardEvent;
			expect(() => editor.editing.view.fire('paste', event)).not.toThrow();
			expect(editor.getData()).toBe('<p>"hello"</p>');
		} finally {
			await editor.destroy();
		}
	});
});
