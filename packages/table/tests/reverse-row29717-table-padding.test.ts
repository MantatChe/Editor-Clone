// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 29717 table padding', () => {
	it('preserves table element padding so the WYSIWYG table renders the imported spacing', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table style="padding-top:10px;padding-left:12px;border:1px solid rgb(1,2,3)"><tbody><tr><td><p>Cell</p></td></tr></tbody></table>',
		);
		editor.editing.forceRender();

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewTable = editor.editing.mapper.toViewElement(table);

		expect(editor.getData()).toBe(
			'<table style="padding-top:10px;padding-left:12px;border:1px solid rgb(1,2,3)"><tr><td><p>Cell</p></td></tr></table>',
		);
		expect(viewTable?.getAttribute('style')).toContain('padding-top:10px');
		expect(viewTable?.getAttribute('style')).toContain('padding-left:12px');

		await editor.destroy();
	});
});
