// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Enter, TestEditor } from './_helpers.js';

class TableLikeBlockFixtureEditing extends Plugin {
	static override readonly pluginName = 'TableLikeBlockFixtureEditing';

	override init(): void {
		this.editor.model.schema.register('table', { inheritAllFrom: '$blockObject' });
	}
}

describe('global row 24301 / tinymce#1528 table boundary Enter behavior', () => {
	it('inserts an empty paragraph after a sole table-like block when Enter is pressed at its root boundary', async () => {
		const editor = await TestEditor.create({ initialData: '' }, [Enter, TableLikeBlockFixtureEditing]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const table = writer.insertElement('table', {}, root, 0);
			writer.setSelection(writer.createPositionAfter(table));
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(root.childCount).toBe(2);
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(1));
		await editor.destroy();
	});
});
