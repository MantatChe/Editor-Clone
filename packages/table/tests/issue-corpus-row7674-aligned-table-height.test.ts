// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_HEIGHT } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7674 / reference-editor#6256', () => {
	it('applies a changed table height immediately after alignment is set', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(table.getChild(0) as model.Element));
		});

		editor.execute('tableProperties', { alignment: 'right' });
		editor.execute('tableProperties', { height: '500px' });
		editor.editing.forceRender();

		const viewTable = editor.editing.mapper.toViewElement(table);
		expect(table.getAttribute(TABLE_HEIGHT)).toBe('500px');
		expect(viewTable?.getAttribute('style')).toContain('height:500px');
		expect(editor.getData()).toContain('height:500px');

		await editor.destroy();
	});
});
