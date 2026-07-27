// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';
import { TABLE } from '../src/index.js';

describe('reverse row 28954 / tinymce#7724', () => {
	it('scrolls the new last-cell row into view after Tab creates it', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const root = editor.model.getRoot('main')!;
		const table = root.getChild(0) as model.Element;
		const paragraph = ((table.getChild(0) as model.Element).getChild(0) as model.Element).getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const scrollSpy = vi.spyOn(editor.editing.view, 'scrollToTheSelection');

		const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect((root.getChild(0) as model.Element).name).toBe(TABLE);
		expect(((root.getChild(0) as model.Element).getChild(1) as model.Element).name).toBe('tableRow');
		expect(editor.model.selection.getFirstPosition()?.path).toEqual([0, 1, 0, 0, 0]);
		expect(scrollSpy).toHaveBeenCalledTimes(1);

		await editor.destroy();
	});
});
