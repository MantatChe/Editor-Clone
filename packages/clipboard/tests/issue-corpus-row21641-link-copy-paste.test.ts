// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkEditing } from '@editor-clone/link';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function transfer(): ClipboardEvent & { readonly written: Map<string, string> } {
	const written = new Map<string, string>();
	return {
		written,
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => written.get(type) ?? '',
			setData: (type: string, value: string) => written.set(type, value),
		},
	} as unknown as ClipboardEvent & { readonly written: Map<string, string> };
}

function paste(html: string, plain: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('Quill issue row 21641 / quill#2508', () => {
	it('preserves a custom link URL when copying and pasting linked text', async () => {
		const editor = await TestEditor.create({ initialData: '<p><a href="abc123">random</a></p>' }, [
			Paragraph,
			LinkEditing,
			Clipboard,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		const copied = transfer();
		editor.editing.view.fire('copy', copied);

		expect(copied.written.get('text/html')).toContain('href="abc123"');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.fire('paste', paste(copied.written.get('text/html') ?? '', copied.written.get('text/plain') ?? ''));

		expect(editor.getData()).toBe('<p><a href="abc123">randomrandom</a></p>');
		await editor.destroy();
	});
});
