// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Image } from '@editor-clone/image';
import { model } from '@editor-clone/engine';
import { Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 16843 / slate#781', () => {
	it('selects a preceding void image instead of deleting it', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<figure class="image"><img src="/x.png" alt="x"></figure><p>after</p>' },
			[Paragraph, Typing, Image],
		);
		try {
			const root = editor.model.getRoot('main')!;
			const paragraph = root.getChild(1) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

			const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
			editor.editing.view.fire('keydown', event);

			expect(event.defaultPrevented).toBe(true);
			expect(editor.model.selection.getSelectedElement()).toBe(root.getChild(0));
			expect(editor.getData()).toContain('<figure class="image"><img src="/x.png" alt="x"></figure>');
		} finally {
			await editor.destroy();
		}
	});
});
