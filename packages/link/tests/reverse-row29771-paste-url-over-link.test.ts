// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { model } from '@editor-clone/engine';
import { Link } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 29771 / tinymce#9774 paste URL over existing link', () => {
	it('updates the selected link href from a plain URL clipboard payload without double-encoding query params', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Clipboard, Link]);
		const pastedUrl = 'https://test.com?param1=1&param2=2';
		editor.setData('<p><a href="https://old.example">old</a></p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 3)),
			);
		});

		editor.editing.view.fire('paste', createPasteEvent(pastedUrl, pastedUrl));
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p><a href="https://test.com/?param1=1&amp;param2=2" target="_blank" rel="noopener noreferrer">old</a></p>',
		);
		await editor.destroy();
	});
});
