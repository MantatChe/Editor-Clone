// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 19337 / reference-editor#19337', () => {
	it('uses margin alignment rather than float when aligning a table left', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Reply text</p><table><tr><td>Data</td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));
		editor.execute('tableProperties', { alignment: 'left' });

		const data = editor.getData();
		expect(data).not.toContain('float:');
		expect(data).toContain('margin-right:auto');
		await editor.destroy();
	});
});
