// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { BoldEditing } from '../../basic-styles/src/index.js';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function paste(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : 'pasted'),
		},
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 29739 / tinymce#9698 remove pasted bold', () => {
	it('allows bold formatting to be removed from pasted strong text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, BoldEditing, Clipboard]);
		editor.setData('<p></p>');
		editor.editing.view.fire('paste', paste('<p><strong>calendar text</strong></p>'));
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('bold');

		expect(editor.getData()).toBe('<p>calendar text</p>');
		await editor.destroy();
	});
});
