// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse corpus row 29760 / tinymce#9747', () => {
	it('preserves custom table classes while toggling captions', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table class="report-table custom"><tr><td><p>A</p></td></tr></table>');

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(table, 'end')));
		editor.execute('toggleTableCaption', { text: 'Summary', position: 'bottom' });
		editor.execute('toggleTableCaption');
		editor.execute('toggleTableCaption', { text: 'Summary again', position: 'bottom' });

		expect(editor.getData()).toBe(
			'<table class="report-table custom" style="caption-side:bottom"><caption>Summary again</caption><tr><td><p>A</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});
});
