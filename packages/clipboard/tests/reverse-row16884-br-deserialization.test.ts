// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { HardBreak } from '@editor-clone/hard-break';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16884 / slate#842', () => {
	it('does not turn consecutive br elements into extra blank paragraphs', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, HardBreak, Clipboard]);
		try {
			const event = {
				preventDefault: vi.fn(),
				clipboardData: {
					getData: (type: string) =>
						type === 'text/html' ? '<div>1<br>2<br>3<br>4</div>' : type === 'text/plain' ? '1\n2\n3\n4' : '',
				},
			} as unknown as ClipboardEvent;
			editor.editing.view.fire('paste', event);

			expect(editor.getData()).not.toContain('<p></p><p>');
			expect(editor.getData()).toContain('1<br>2<br>3<br>4');
		} finally {
			await editor.destroy();
		}
	});
});
