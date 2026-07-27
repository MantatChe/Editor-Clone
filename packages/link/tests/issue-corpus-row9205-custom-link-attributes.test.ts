// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { LinkEditing } from '../src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';

describe('Issue corpus row 9205 / reference-editor#8568', () => {
	it('keeps custom attributes on the same link element as href', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'a', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);
		editor.setData('<p><a href="https://example.com" class="custom-link" data-kind="custom">link name</a></p>');
		const data = editor.getData();

		expect(data).toContain('<a');
		expect(data.match(/<a\b/g)?.length ?? 0).toBe(1);
		expect(data).toContain('href="https://example.com"');
		expect(data).toContain('class="custom-link"');
		expect(data).toContain('data-kind="custom"');
		await editor.destroy();
	});
});
