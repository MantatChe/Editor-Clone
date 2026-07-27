// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { List } from '../src/index.js';
import { Paragraph, Typing, TypingTestEditor } from '../../typing/tests/_helpers.js';

describe('issue corpus row 16861 / slate#812', () => {
	it('removes the list wrapper after deleting its only item content', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<ol><li>one</li></ol>' }, [Paragraph, List, Typing]);
		try {
			const root = editor.model.getRoot('main')!;
			const list = root.getChild(0)!;
			const item = list.getChild(0)!;
			const content = item.getChild(0)!;
			editor.model.change(writer => {
				if (content instanceof model.Element) writer.setSelection(writer.createRangeIn(content));
				else writer.setSelection(writer.createRange(writer.createPositionBefore(content), writer.createPositionAfter(content)));
			});
			const event = new InputEvent('beforeinput', { inputType: 'deleteContentBackward', bubbles: true, cancelable: true });
			editor.editing.view.fire('beforeinput', event);

			expect(editor.getData()).not.toContain('<ol>');
		} finally {
			await editor.destroy();
		}
	});
});
