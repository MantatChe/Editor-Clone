// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';
import { Table } from '../src/index.js';

describe('reverse row 28849 / tinymce#7378 exact probe', () => {
	it('does not create an extra empty paragraph after changing font size then inserting a table', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			writer.setSelectionAttribute('fontSize', '36pt');
		});
		editor.execute('insertTable', { rows: 2, columns: 2 });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<table><tr><td><p></p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});
});
