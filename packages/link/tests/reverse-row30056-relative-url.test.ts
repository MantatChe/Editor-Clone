// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 30056 / tinymce#11100 relative URL conversion', () => {
	it('converts a same-origin absolute query URL without undefined path segments', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					relativeUrls: true,
					documentBaseUrl: 'http://www.example.com/path1/',
				},
			},
			[Paragraph, LinkEditing],
		);
		editor.setData('<p>target</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		editor.execute('link', { href: 'http://www.example.com/path1?no=1' });

		expect(editor.getData()).toContain('href="../path1?no=1"');
		expect(editor.getData()).not.toContain('undefined');
		await editor.destroy();
	});

	it('keeps cross-origin absolute URLs absolute', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					relativeUrls: true,
					documentBaseUrl: 'https://www.example.com/path1/',
				},
			},
			[Paragraph, LinkEditing],
		);
		editor.setData('<p>target</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		editor.execute('link', { href: 'https://cdn.example.net/asset?id=1' });

		expect(editor.getData()).toContain('href="https://cdn.example.net/asset?id=1"');
		await editor.destroy();
	});
});
