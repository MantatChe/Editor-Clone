// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { MentionEditing, Paragraph, TestEditor, Typing } from './_helpers.js';

function flushAsync(): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, 0));
}

describe('issue corpus row 16124 / reference-editor#19710', () => {
	it('closes the mention panel when the caret block leaves the editing root viewport', async () => {
		const editor = await TestEditor.create(
			{ mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] } },
			[Paragraph, Typing, MentionEditing],
		);
		const root = document.createElement('div');
		const block = document.createElement('p');
		root.append(block);
		document.body.append(root);
		editor.editing.view.getDomRoot = () => root;
		Object.defineProperty(root, 'getBoundingClientRect', {
			configurable: true,
			value: () => ({ left: 0, top: 0, right: 300, bottom: 100, width: 300, height: 100 }),
		});
		Object.defineProperty(block, 'getBoundingClientRect', {
			configurable: true,
			value: () => ({ left: 0, top: 180, right: 200, bottom: 220, width: 200, height: 40 }),
		});
		try {
			editor.setData('<p>@a</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
			await flushAsync();
			await flushAsync();

			expect(document.querySelector('.ck-mention-contextual')).toBeTruthy();
			root.dispatchEvent(new Event('scroll'));
			expect(document.querySelector('.ck-mention-contextual')).toBeNull();
		} finally {
			root.remove();
			await editor.destroy();
		}
	});
});
