// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { AutoLink, LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function plainPaste(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: { getData: (type: string) => (type === 'text/plain' ? text : '') },
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 29462 / tinymce#9013 smart-paste link target', () => {
	it('applies the external-link target when a URL is pasted over selected text', async () => {
		const editor = await TestEditor.create(
			{ link: { addTargetToExternalLinks: true } },
			[Paragraph, LinkEditing, AutoLink, Clipboard],
		);
		editor.setData('<p>A link</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 2), writer.createPositionAt(paragraph, 6)),
			);
		});

		editor.editing.view.fire('paste', plainPaste('https://github.com'));

		expect(editor.getData()).toBe(
			'<p>A <a href="https://github.com" target="_blank" rel="noopener noreferrer">link</a></p>',
		);
		await editor.destroy();
	});
});
