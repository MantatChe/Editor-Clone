// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function paste(html: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: { getData: (type: string) => (type === 'text/html' ? html : '') },
	} as unknown as ClipboardEvent;
}

describe('Quill issue row 21805 / quill#2686', () => {
	it('retains basic inline formatting from Word-like clipboard HTML', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, BoldEditing, ItalicEditing, Clipboard]);
		editor.editing.view.fire(
			'paste',
			paste('<p class="MsoNormal">Normal <b>bold</b> and <i>italic</i></p>'),
		);

		expect(editor.getData()).toBe('<p>Normal <strong>bold</strong> and <em>italic</em></p>');
		await editor.destroy();
	});
});
