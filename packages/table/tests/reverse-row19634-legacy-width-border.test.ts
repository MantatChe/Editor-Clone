// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_BORDER, TABLE_WIDTH } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('reverse rows 19634 and 19665 / reference-editor#19634, #19665', () => {
	it('keeps legacy border width and percentage table width units', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table border="2" width="100%"><tr><td>Cell</td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(table.getAttribute(TABLE_BORDER)).toBe('2px solid');
		expect(table.getAttribute(TABLE_WIDTH)).toBe('100%');
		expect(editor.getData()).toContain('style="width:100%;border:2px solid"');
		expect(editor.getData()).not.toContain('100%px');
		await editor.destroy();
	});
});
