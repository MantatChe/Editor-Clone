// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16815 / slate#734', () => {
	it('preserves formatting when copied content is pasted back into the editor', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p><strong>bold</strong> tail</p>' },
			[Paragraph, BoldEditing, Clipboard],
		);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			const copied = new Map<string, string>();
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
				);
			});

			const copyEvent = {
				preventDefault: vi.fn(),
				clipboardData: { setData: vi.fn((type: string, value: string) => copied.set(type, value)) },
			} as unknown as ClipboardEvent;
			editor.editing.view.fire('copy', copyEvent);

			expect(copyEvent.preventDefault).toHaveBeenCalledTimes(1);
			expect(copied.get('text/plain')).toBe('bold');
			expect(copied.get('text/html')).toContain('<strong>bold</strong>');

			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
			const pasteEvent = {
				preventDefault: vi.fn(),
				clipboardData: {
					getData: (type: string) => copied.get(type) ?? '',
					files: { length: 0, item: () => null },
					items: { length: 0 },
				},
			} as unknown as ClipboardEvent;
			editor.editing.view.fire('paste', pasteEvent);

			expect(pasteEvent.preventDefault).toHaveBeenCalledTimes(1);
			expect(editor.getData()).toBe('<p><strong>bold</strong> tail<strong>bold</strong></p>');
		} finally {
			await editor.destroy();
		}
	});
});
