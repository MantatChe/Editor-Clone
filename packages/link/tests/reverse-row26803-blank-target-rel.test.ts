// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 26803 / tinymce#4229 blank target rel preservation', () => {
	it('preserves rel=nofollow and adds noopener/noreferrer for target blank source links', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'a', attributes: ['rel'] }],
				},
			},
			[Paragraph, LinkEditing],
		);

		editor.setData(
			'<p><a href="/" rel="nofollow">Link no follow</a></p>' +
				'<p><a href="/" target="_blank" rel="nofollow">Link blank nofollow</a></p>' +
				'<p><a href="/" target="_blank" rel="nofollow noreferrer noopener">Link blank nofollow noreferrer noopener</a></p>',
		);

		const data = editor.getData();
		expect(data).toContain('<a href="/" rel="nofollow">Link no follow</a>');
		expect(data).toMatch(
			new RegExp(
				'<a href="/" target="_blank" rel="(?=[^"]*nofollow)(?=[^"]*noopener)(?=[^"]*noreferrer)[^"]*">Link blank nofollow</a>',
			),
		);
		expect(data).toMatch(
			new RegExp(
				'<a href="/" target="_blank" rel="(?=[^"]*nofollow)(?=[^"]*noopener)(?=[^"]*noreferrer)[^"]*">Link blank nofollow noreferrer noopener</a>',
			),
		);
		await editor.destroy();
	});
});
