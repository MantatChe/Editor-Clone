// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Table } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28714 / tinymce#7064', () => {
	it('does not enable table insertion when a noneditable table is selected', async () => {
		const editor = await TestEditor.create(
			{ generalHtmlSupport: { allow: [{ name: 'table', attributes: ['contenteditable'] }] } },
			[Paragraph, Table, GeneralHtmlSupport],
		);
		editor.setData('<table contenteditable="false"><tr><td><p>Locked</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));
		const command = editor.commands.get('insertTable')!;
		command.refresh();
		expect(command.isEnabled).toBe(false);
		editor.execute('insertTable', { rows: 1, columns: 1 });
		expect(editor.getData()).not.toContain('<table contenteditable="false"><tr><td><p>Locked</p></td></tr><tr>');
		expect(editor.getData()).toContain('Locked');
		await editor.destroy();
	});
});
