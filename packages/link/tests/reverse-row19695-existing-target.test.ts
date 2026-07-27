// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import LinkEditing from '../src/linkediting.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16116 / reference-editor#19695', () => {
	it('updates an existing target when enabling the manual new-tab decorator', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					decorators: {
						addTargetToLinks: {
							mode: 'manual',
							label: 'Open in a new tab',
							attributes: { target: '_blank', rel: 'noopener noreferrer' },
						},
					},
				},
			},
			[Paragraph, LinkEditing],
		);
		try {
			editor.setData('<p><a href="https://example.com" target="_self">Link</a></p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

			editor.execute('link', {
				href: 'https://example.com',
				decorators: { addTargetToLinks: true },
			});

			const data = editor.getData();
			expect(data.match(/<a\b/g)).toHaveLength(1);
			expect(data).toContain('target="_blank"');
			expect(data).toContain('rel="noopener noreferrer"');
			expect(data).not.toContain('target="_self"');
		} finally {
			await editor.destroy();
		}
	});
});
