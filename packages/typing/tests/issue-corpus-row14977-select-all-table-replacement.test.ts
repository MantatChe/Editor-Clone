// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { SelectAll } from '../../select-all/src/index.js';
import { Table } from '../../table/src/index.js';
import { Typing, TypingTestEditor, Paragraph } from './_helpers.js';

describe('issue corpus row 14977 / reference-editor#17294', () => {
	it('replaces the whole document when typing after selectAll with a table at the boundary', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, Table, SelectAll, Typing]);
		editor.setData('<p>before</p><table><tbody><tr><td><p>cell</p></td></tr></tbody></table>');

		editor.execute('selectAll');
		expect(editor.model.selection.isCollapsed).toBe(false);
		expect(editor.model.selection.containsEntireContent(editor.model.getRoot('main')!)).toBe(true);
		expect(editor.commands.get('input')?.isEnabled).toBe(true);
		editor.execute('input', { text: 'replacement' });

		expect(editor.getData()).toBe('<p>replacement</p>');
		await editor.destroy();
	});
});
