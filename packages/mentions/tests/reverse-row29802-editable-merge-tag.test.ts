// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '../../paragraph/dist/index.js';
import { insertTextAtSelection } from '../../typing/dist/index.js';
import { MENTION_ATTRIBUTE, MentionsEditing } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, MentionsEditing]);
		return editor;
	}
}

describe('reverse exact row 29802 — inserted merge-tag text remains editable', () => {
	it('edits inside an inserted mention while preserving its merge-tag annotation', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute('insertMention', { mention: '{{ customer | upper }}' });

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 11));
			insertTextAtSelection(writer, editor.model.selection, 'name ');
		});

		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('{{ customername  | upper }}');
		expect(text.getAttribute(MENTION_ATTRIBUTE)).toBe('{{ customer | upper }}');
		expect(editor.getData()).toContain('class="mention"');
		expect(editor.getData()).toContain('{{ customername  | upper }}');
		await editor.destroy();
	});
});
