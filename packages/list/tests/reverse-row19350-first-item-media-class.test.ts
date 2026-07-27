// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Image } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { Style } from '../../style/src/index.js';
import { List } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19350 / reference-editor#19350', () => {
	it('keeps the list class when media is inserted into its first item', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, Image, Style]);
		editor.setData('<ul class="custom-list"><li>Item</li><li>Second</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as any;
		const item = list.getChild(0);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));
		editor.execute('insertImage', { src: 'https://example.test/image.png' });

		expect(editor.getData()).toContain('<ul class="custom-list">');
		await editor.destroy();
	});
});
