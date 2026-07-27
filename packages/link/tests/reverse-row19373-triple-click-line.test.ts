// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 19373 / reference-editor#19373', () => {
	it('applies a link to a whole-line selection', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Entire line</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end'))),
		);

		editor.execute('link', { href: 'https://example.test' });
		expect(editor.getData()).toBe(
			'<p><a href="https://example.test" target="_blank" rel="noopener noreferrer">Entire line</a></p>',
		);
		await editor.destroy();
	});
});
