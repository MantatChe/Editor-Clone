// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard, plainTextToHtml } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function contextMenuPasteEvent(html: string, plainText: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plainText : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('Slate issue replay: row 17323 / slate#1680', () => {
	it('pastes clipboard content into an empty paragraph through the paste pipeline', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);

		expect(() =>
			editor.editing.view.fire('paste', contextMenuPasteEvent('<p>context-menu paste</p>', 'context-menu paste')),
		).not.toThrow();
		expect(editor.getData()).toBe('<p>context-menu paste</p>');

		await editor.destroy();
	});

	it('row 17324 / slate#1681: preserves solo carriage returns as empty lines', () => {
		const pasted = 'This has a different new line\r\r\r\rThis is the final line.';

		expect(plainTextToHtml(pasted)).toBe(
			'<p>This has a different new line</p><p></p><p></p><p></p><p>This is the final line.</p>',
		);
	});
});
