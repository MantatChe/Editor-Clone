// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter, TestEditor } from './_helpers.js';
import { Highlight } from '../../highlight/dist/index.js';

describe('global row 24325 / tinymce#1557 Enter after highlighted text', () => {
	it('moves from a highlighted second line to the fourth line after two Enter presses', async () => {
		const editor = await TestEditor.create({ initialData: '<p>first</p><p>second</p>' }, [Paragraph, Highlight, Enter]);
		const root = editor.model.getRoot('main')!;
		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(second)));
		editor.execute('highlight', { value: 'yellowMarker' });
		await Promise.resolve();
		const highlightedSecond = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(highlightedSecond, 'end')));

		for (let i = 0; i < 2; i++) {
			const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
			editor.editing.view.fire('keydown', event);
			expect(event.defaultPrevented).toBe(true);
		}

		expect(root.childCount).toBe(4);
		const caret = editor.model.selection.getFirstPosition();
		expect(caret?.parent).toBe(root.getChild(3));
		await editor.destroy();
	});
});
