// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { AutoLink, LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createPasteEvent(plain: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 30018 / tinymce#10741 autolink entity text', () => {
	it('keeps ampersand-prefixed URL path text literal during plain-text paste autolink', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink, Clipboard]);
		editor.setData('<p></p>');

		editor.editing.view.fire('paste', createPasteEvent('https://github.com/&sect'));
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toContain('href="https://github.com/&amp;sect"');
		expect(editor.getData()).toContain('>https://github.com/&amp;sect</a>');
		expect(editor.getData()).not.toContain('§');
		await editor.destroy();
	});
});
