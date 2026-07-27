// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkEditing } from '@editor-clone/link';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function copyEvent(): ClipboardEvent & { readonly written: Map<string, string> } {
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

describe('Quill issue row 21798 / quill#2677', () => {
	it('keeps a relative link relative when copying and pasting it', async () => {
		const editor = await TestEditor.create({ initialData: '<p><a href="/relative/path">Link</a></p>' }, [
			Paragraph,
			LinkEditing,
			Clipboard,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		const copied = copyEvent();
		editor.editing.view.fire('copy', copied);
		expect(copied.written.get('text/html')).toContain('href="/relative/path"');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.fire('paste', {
			preventDefault: vi.fn(),
			clipboardData: { getData: (type: string) => copied.written.get(type) ?? '' },
		} as unknown as ClipboardEvent);

		expect(editor.getData()).toContain('href="/relative/path"');
		expect(editor.getData()).not.toContain('http://localhost');
		await editor.destroy();
	});
});
