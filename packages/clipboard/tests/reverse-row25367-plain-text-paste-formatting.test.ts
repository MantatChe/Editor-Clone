// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createPlainTextPasteEvent(text: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 25367 / tinymce#2585 plain text paste formatting', () => {
	it('does not inherit surrounding bold when plain text is pasted into the middle of a bold word', async () => {
		const editor = await TestEditor.create({}, [Paragraph, BoldEditing, Clipboard]);
		editor.setData('<p><strong>word</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));

		editor.editing.view.fire('paste', createPlainTextPasteEvent('MYCONTENT'));

		expect(editor.getData()).toBe('<p><strong>wo</strong>MYCONTENT<strong>rd</strong></p>');
		await editor.destroy();
	});
});
