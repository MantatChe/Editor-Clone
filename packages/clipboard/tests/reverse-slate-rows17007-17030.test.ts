// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Clipboard, viewToPlainText } from '../src/index.js';
import { dataprocessor } from '@editor-clone/engine';
import { Heading } from '@editor-clone/heading';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';

function pasteEvent(html: string, plainText = ''): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plainText : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('Slate issue replay: rows 17007, 17014 and 17030', () => {
	it('row 17007 / slate#1090: keeps an empty paragraph in plain-text serialization', () => {
		const processor = new dataprocessor.HtmlDataProcessor();
		const fragment = processor.toView('<p>line1</p><p></p><p>line3</p>');

		expect(viewToPlainText(fragment)).toBe('line1\n\nline3');
	});

	it('row 17014 / slate#1105: external heading HTML is imported without DOM-node coercion', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
						{ model: 'heading2', view: 'h2', title: 'Heading 2' },
					],
				},
			},
			[Paragraph, Heading, BoldEditing, Clipboard],
		);

		expect(() => editor.editing.view.fire('paste', pasteEvent('<h1>Some text</h1><p>Next</p>'))).not.toThrow();
		expect(editor.getData()).toBe('<h1>Some text</h1><p>Next</p>');

		await editor.destroy();
	});

	it('row 17030 / slate#1129: foreign HTML paste does not require editor-generated metadata', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
						{ model: 'heading2', view: 'h2', title: 'Heading 2' },
					],
				},
			},
			[Paragraph, Heading, BoldEditing, Clipboard],
		);
		expect(() =>
			editor.editing.view.fire('paste', pasteEvent('<h2>Foreign heading</h2><p>External HTML</p>')),
		).not.toThrow();
		expect(editor.getData()).toBe('<h2>Foreign heading</h2><p>External HTML</p>');

		await editor.destroy();
	});
});
