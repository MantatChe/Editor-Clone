// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../../typing/src/index.js';
import { LINK_HREF, LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 27623 / tinymce#5131 rapid typing while editing selected link text', () => {
	it('keeps the link attribute on all inserted characters after replacing selected link text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, LinkEditing]);
		editor.setData('<p><a href="/docs">old</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		for (const character of 'newtext') {
			editor.editing.view.fire(
				'beforeinput',
				new InputEvent('beforeinput', { inputType: 'insertText', data: character, cancelable: true }),
			);
		}

		expect(editor.getData()).toBe('<p><a href="/docs">newtext</a></p>');
		const inserted = paragraph.getChild(0) as model.Text;
		expect(inserted.data).toBe('newtext');
		expect(inserted.getAttribute(LINK_HREF)).toBe('/docs');
		await editor.destroy();
	});
});
