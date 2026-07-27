// SPDX-License-Identifier: MIT
// Minimal reproducer for the Notion paste crash:
//   RangeError: offsetToIndex: offset 9 exceeds element content (max=7)
//
// Oracle: no tag enumeration — paste must not throw and must preserve visible text.

import { describe, expect, it } from 'vitest';
import { TestEditor, extractVisibleTextTokens } from './_helpers.js';

const NOTION_HTML = `
<div data-block-id="xxx"><div><h2 style="font-weight:600;font-size:1.5em">Sprint Planning</h2></div></div>
<div data-block-id="yyy"><div><p>Key deliverables for this sprint:</p></div></div>
<div data-block-id="zzz"><div><ul><li><div>Implement paste handler</div></li><li><div>Fix selection bugs</div></li><li><div>Add unit tests</div></li></ul></div></div>
`;

describe('Notion paste repro', () => {
	it('does not throw RangeError on Notion-shaped data-block-id paste (insertHtml direct)', async () => {
		const editor = await TestEditor.create();
		try {
			editor.setData('<p>&nbsp;</p>');
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				writer.setSelection(writer.createPositionAt(root.getChild(0)!, 0));
			});

			expect(() => editor.data.insertHtml(NOTION_HTML)).not.toThrow();

			const output = editor.getData();
			for (const token of extractVisibleTextTokens(NOTION_HTML)) {
				if (token === ':' || token === '-') continue;
				expect(output, `output should retain token "${token}":\n${output}`).toContain(token);
			}
		} finally {
			await editor.destroy();
		}
	});

	it.each([
		'<div><div><div><p>x</p></div></div></div>',
		'<div data-x="a"><div data-x="b"><div data-x="c"><p>x</p></div></div></div>',
		'<div><ul><li><div>a</div></li><li><div>b</div></li></ul></div>',
		'<div><h1>a</h1><div><h2>b</h2><div><h3>c</h3></div></div></div>',
		'<div><div><div><div><div><div><div><div><div><p>deep</p></div></div></div></div></div></div></div></div></div>',
		'<div data-block-id="a"><div><div><p>one</p><p>two</p><p>three</p></div></div></div>',
		'<p>&nbsp;</p><div data-block-id="z"><div><h2>title</h2></div></div>',
	])('insertHtml does not throw on nested-div shape: %s', async (html: string) => {
		const editor = await TestEditor.create();
		try {
			editor.setData('<p>&nbsp;</p>');
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				writer.setSelection(writer.createPositionAt(root.getChild(0)!, 0));
			});
			expect(() => editor.data.insertHtml(html)).not.toThrow();
		} finally {
			await editor.destroy();
		}
	});
});
