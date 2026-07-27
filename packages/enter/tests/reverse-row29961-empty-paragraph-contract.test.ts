// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 29961 / tinymce#10423 empty paragraph contract', () => {
	it('creates a real empty model paragraph at block end without requiring serialized NBSP filler data', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Text</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }),
		);

		const root = editor.model.getRoot('main')!;
		const emptyParagraph = root.getChild(1) as model.Element;
		expect(emptyParagraph.name).toBe('paragraph');
		expect(emptyParagraph.isEmpty).toBe(true);
		expect(editor.editing.mapper.toViewElement(emptyParagraph)?.name).toBe('p');
		expect(editor.getData()).toBe('<p>Text</p><p></p>');
		expect(editor.getData()).not.toContain('&nbsp;');
		await editor.destroy();
	});
});
