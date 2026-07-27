// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Widget } from '../src/index.js';

class InlineVoidEditor extends Editor {
	static async create(): Promise<InlineVoidEditor> {
		const editor = new InlineVoidEditor({ plugins: [Widget] });
		editor.model.schema.register('paragraph', { inheritAllFrom: '$block' });
		editor.model.schema.register('inlineVoid', {
			inheritAllFrom: '$inlineObject',
			allowIn: 'paragraph',
		});
		editor.conversion.for('upcast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		await editor._bootstrap();
		return editor;
	}
}

describe('issue corpus row 16796 / slate#710', () => {
	it('traverses both edges of an inline void object without throwing', async () => {
		const editor = await InlineVoidEditor.create();
		try {
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				const paragraph = writer.createElement('paragraph');
				const inlineVoid = writer.createElement('inlineVoid');
				writer.insertText('A', {}, paragraph, 0);
				writer.insert(inlineVoid, paragraph, 1);
				writer.insertText('B', {}, paragraph, 2);
				writer.append(paragraph, root);
				writer.setSelection(writer.createPositionAt(paragraph, 1));
			});

			const event = (key: string) =>
				editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

			expect(() => event('ArrowRight')).not.toThrow();
			expect((editor.model.selection.getSelectedElement() as model.Element | null)?.name).toBe('inlineVoid');
			expect(() => event('ArrowRight')).not.toThrow();
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
			expect(() => event('ArrowLeft')).not.toThrow();
			expect((editor.model.selection.getSelectedElement() as model.Element | null)?.name).toBe('inlineVoid');
			expect(() => event('ArrowLeft')).not.toThrow();
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);
		} finally {
			await editor.destroy();
		}
	});
});
