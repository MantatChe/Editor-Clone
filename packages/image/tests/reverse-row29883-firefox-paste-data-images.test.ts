// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Clipboard } from '../../clipboard/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Image } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('row 29883 / tinymce#10103: paste_data_images false', () => {
	it('blocks Firefox-style clipboard image items without disabling other image features', async () => {
		const editor = await TestEditor.create({ paste_data_images: false });
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		const file = new File(['png'], 'firefox-clipboard.png', { type: 'image/png' });
		const event = {
			defaultPrevented: false,
			preventDefault: vi.fn(),
			clipboardData: {
				files: { length: 0, item: () => null },
				items: {
					0: {
						kind: 'file',
						type: 'image/png',
						getAsFile: () => file,
					},
					length: 1,
				},
				getData: () => '',
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('paste', event);
		await new Promise(resolve => setTimeout(resolve, 20));

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Before</p>');
		expect(editor.commands.has('insertImage')).toBe(true);
		await editor.destroy();
	});

	it('also removes data-URI image markup through the shared clipboard pipeline', async () => {
		const editor = await TestEditor.create(
			{ image: { pasteDataImages: false } },
			[Paragraph, Clipboard, Image],
		);
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const event = {
			defaultPrevented: false,
			preventDefault: vi.fn(),
			clipboardData: {
				files: { length: 0, item: () => null },
				items: { length: 0 },
				getData: (type: string) =>
					type === 'text/html'
						? '<p><img src="data:image/png;base64,cG5n"></p>'
						: '',
			},
		} as unknown as ClipboardEvent;

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Before</p>');
		await editor.destroy();
	});
});
