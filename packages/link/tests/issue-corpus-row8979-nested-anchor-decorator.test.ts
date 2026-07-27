// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Issue corpus row 8979 / reference-editor#8230', () => {
	it('does not nest anchors when automatic and manual target decorators overlap', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: true,
				decorators: {
					isExternal: {
						mode: 'manual',
						label: 'is top',
						attributes: { target: '_top' },
					},
				},
			},
			plugins: [LinkEditing],
		});
		editor.setData('<p>linked text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 11)),
			);
		});
		editor.execute('link', { href: 'https://example.com', decorators: { isExternal: true } });

		const data = editor.getData();
		expect(data).toMatch(/<a href="https:\/\/example\.com" target="_top"(?: rel="[^"]+")?>linked text<\/a>/);
		expect(data.match(/<a\b/g)?.length ?? 0).toBe(1);
		await editor.destroy();
	});
});
