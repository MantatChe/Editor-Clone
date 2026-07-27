// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function paste(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: { getData: (type: string) => (type === 'text/plain' ? text : '') },
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 29960 / tinymce#10422 plain paste current line', () => {
	it('inserts plain text at the current caret without creating a new line', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Clipboard]);
		editor.setData('<p>alpha</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.fire('paste', paste(' beta'));

		expect(editor.getData()).toBe('<p>alpha beta</p>');
		await editor.destroy();
	});
});
