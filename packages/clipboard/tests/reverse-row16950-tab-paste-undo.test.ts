// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { Undo } from '@editor-clone/undo';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16950 / slate#960', () => {
	it('keeps tab paste stable across a following edit and undo', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard, Typing, Undo]);
		try {
			const event = {
				preventDefault: vi.fn(),
				clipboardData: { getData: (type: string) => (type === 'text/plain' ? 'A\tB' : '') },
			} as unknown as ClipboardEvent;
			editor.editing.view.fire('paste', event);
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			expect(editor.getData()).toContain('A\tB');

			editor.model.change(writer => writer.insertText('C', {}, paragraph, 'end'));
			expect(() => editor.execute('undo')).not.toThrow();
			expect(editor.getData()).toContain('A\tB');
		} finally {
			await editor.destroy();
		}
	});
});
