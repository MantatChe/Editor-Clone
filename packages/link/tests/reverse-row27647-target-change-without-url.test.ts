// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 27647 / tinymce#5155 link target change without URL change', () => {
	it('removes a target decorator when the href stays unchanged', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					addTargetToExternalLinks: false,
					decorators: {
						openInNewTab: {
							mode: 'manual',
							label: 'Open in new tab',
							attributes: { target: '_blank', rel: 'noopener noreferrer' },
						},
					},
				},
			},
			[Paragraph, LinkEditing],
		);

		editor.setData('<p><a href="/docs" target="_blank" rel="noopener noreferrer">Docs</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		editor.execute('link', { href: '/docs', decorators: { openInNewTab: false } });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p><a href="/docs">Docs</a></p>');
		await editor.destroy();
	});
});
