// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { AutoLink, LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

afterEach(() => {
	vi.useRealTimers();
});

describe('reverse row 29923 / tinymce#10233 paste and terminal typing autolink', () => {
	it('links a URL surrounded by ordinary text in one plain-text paste', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, LinkEditing, AutoLink, Clipboard]);
		editor.setData('<p></p>');

		editor.editing.view.fire(
			'paste',
			createPasteEvent('some text before the URL https://example.com and some text after the URL'),
		);
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>some text before the URL ' +
				'<a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a>' +
				' and some text after the URL</p>',
		);
		await editor.destroy();
	});

	it('links a character-by-character URL after an idle pause without requiring trailing text', async () => {
		vi.useFakeTimers();
		const editor = await TestEditor.create(
			{ autolink: { typingDebounce: 300 } },
			[Paragraph, Typing, LinkEditing, AutoLink],
		);
		editor.setData('<p></p>');

		for (const character of 'https://example.com') {
			editor.editing.view.fire(
				'beforeinput',
				new InputEvent('beforeinput', { inputType: 'insertText', data: character, cancelable: true }),
			);
		}
		expect(editor.getData()).toBe('<p>https://example.com</p>');

		await vi.advanceTimersByTimeAsync(300);

		expect(editor.getData()).toBe(
			'<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">' +
				'https://example.com</a></p>',
		);
		await editor.destroy();
	});
});

function createPasteEvent(plain: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => type === 'text/plain' ? plain : '',
		},
	} as unknown as ClipboardEvent;
}
