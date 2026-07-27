// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Widget } from '../../widget/src/index.js';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	static async create(): Promise<TestEditor> {
		const editor = new TestEditor();
		editor.model.schema.register('inlineVoid', { inheritAllFrom: '$inlineObject', allowIn: 'paragraph' });
		editor.conversion.for('upcast').elementToElement({ view: 'span', model: 'inlineVoid' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'inlineVoid', view: 'span' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'inlineVoid', view: 'span' });
		await editor._bootstrap([Paragraph, Widget, Clipboard]);
		return editor;
	}
}

function paste(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: { length: 0, item: () => null },
			items: [],
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('exact replay row 17806 / slate#2544', () => {
	it('pasting beside a paragraph containing only an inline void preserves the void', async () => {
		const editor = await TestEditor.create();
		try {
			editor.setData('<p><span></span></p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 1)));
			editor.editing.view.fire('paste', paste('text'));
			expect(editor.getData()).toContain('<span></span>');
		} finally {
			await editor.destroy();
		}
	});
});
