// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function paste(html: string, plain: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('TinyMCE issue row 29960 / tinymce#10422', () => {
	it('inserts inline HTML paste at the current paragraph caret', async () => {
		const editor = await TestEditor.create({ initialData: '<p>alpha</p>' }, [Paragraph, Clipboard]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.fire('paste', paste('<p>beta</p>', 'beta'));

		expect(editor.getData()).toBe('<p>alphabeta</p>');
		await editor.destroy();
	});
});
