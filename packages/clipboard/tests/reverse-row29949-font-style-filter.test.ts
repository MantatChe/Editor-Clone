// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { prepareImportedHtml } from '../src/html/prepareimportedhtml.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 29949 / tinymce#10362 converted font style filtering', () => {
	it('applies wildcard disallowed styles after legacy font-to-span conversion', async () => {
		const editor = await TestEditor.create(
			{
				clipboard: {
					disallowedStyles: {
						'*': ['font-family'],
					},
				},
			},
			[Paragraph, Clipboard],
		);

		const prepared = prepareImportedHtml(
			editor,
			'<div><font face="monospace" color="red">Test1</font></div>' +
				'<div><span style="font-family:serif;font-size:16px">Test2</span></div>',
		);

		expect(prepared).toContain('<span style="color: red">Test1</span>');
		expect(prepared).toContain('<span style="font-size: 16px">Test2</span>');
		expect(prepared).not.toContain('font-family');
		await editor.destroy();
	});

	it('supports tag-specific filters without stripping the same property from other elements', async () => {
		const editor = await TestEditor.create(
			{
				clipboard: {
					disallowedStyles: {
						span: 'font-family',
					},
				},
			},
			[Paragraph, Clipboard],
		);

		const prepared = prepareImportedHtml(
			editor,
			'<p style="font-family:serif">Paragraph</p><span style="font-family:monospace;color:blue">Span</span>',
		);

		expect(prepared).toContain('<p style="font-family: serif">Paragraph</p>');
		expect(prepared).toContain('<span style="color: blue">Span</span>');
		await editor.destroy();
	});
});
