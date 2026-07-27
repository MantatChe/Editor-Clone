// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { Link } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 29627 / tinymce#9395 paste image URL over whole selected content', () => {
	it('replaces the selected editor contents with the pasted URL instead of preserving stale content', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Clipboard, Link]);
		const pastedUrl = 'https://example.com/image.png';
		editor.setData('<p>Replace me entirely</p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});

		editor.editing.view.fire('paste', createPasteEvent('', pastedUrl));
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p><a href="https://example.com/image.png" target="_blank" rel="noopener noreferrer">https://example.com/image.png</a></p>',
		);
		await editor.destroy();
	});
});
