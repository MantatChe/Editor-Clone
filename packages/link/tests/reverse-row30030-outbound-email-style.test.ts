// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 30030 / tinymce#10827 outbound email link styling', () => {
	it('serializes configured link color and underline as inline HTML styles', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: {
					emailBrandStyle: {
						mode: 'manual',
						label: 'Email brand link',
						styles: {
							color: '#2671d3',
							'text-decoration': 'underline',
						},
					},
				},
			},
		});
		try {
			editor.setData('<p>Contact sales</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(paragraph, 0),
						writer.createPositionAt(paragraph, paragraph.maxOffset),
					),
				);
			});

			editor.execute('link', {
				href: 'https://example.com/sales',
				decorators: { emailBrandStyle: true },
			});

			expect(editor.getData()).toBe(
				'<p><a href="https://example.com/sales" style="color: #2671d3; text-decoration: underline">Contact sales</a></p>',
			);
		} finally {
			await editor.destroy();
		}
	});
});
