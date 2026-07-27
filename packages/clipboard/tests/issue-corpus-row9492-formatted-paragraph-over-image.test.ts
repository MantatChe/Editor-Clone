// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { BoldEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Image } from '@editor-clone/image';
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

describe('Issue corpus row 9492 / reference-editor#8953', () => {
	it('replaces the image with one pasted paragraph preserving inline formatting', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			Image,
			Clipboard,
		]);
		editor.setData(
			'<p><strong>Bold</strong> and <i>italic</i> tail</p>' +
			'<figure class="image"><img src="data:image/png;base64,AAAA" alt="target"></figure>',
		);

		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		const copied = copyEvent();
		editor.editing.view.fire('copy', copied);

		const image = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		expect(editor.model.selection.getSelectedElement()).toBe(image);
		expect(editor.model.schema.isObject(image)).toBe(true);
		expect(image.parent).toBe(root);
		editor.editing.view.fire('paste', {
			preventDefault: vi.fn(),
			clipboardData: {
				getData: (type: string) => copied.written.get(type) ?? '',
			},
		} as unknown as ClipboardEvent);

		const data = editor.getData();
		expect(data).toBe(
			'<p><strong>Bold</strong> and <em>italic</em> tail</p>' +
			'<p><strong>Bold</strong> and <em>italic</em> tail</p>',
		);
		expect(data.match(/<p>/g)?.length).toBe(2);
		expect(data).not.toContain('<figure class="image">');
		await editor.destroy();
	});
});
