// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Widget } from '../src/index.js';

class InlineWidgetTestEditor extends Editor {
	static async create(): Promise<InlineWidgetTestEditor> {
		const editor = new InlineWidgetTestEditor({ plugins: [Widget] });
		editor.model.schema.register('paragraph', { inheritAllFrom: '$block' });
		editor.model.schema.register('inlineWidget', { inheritAllFrom: '$inlineObject', allowIn: 'paragraph' });
		editor.conversion.for('upcast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		await editor._bootstrap();
		return editor;
	}
}

describe('issue corpus row 16207 / reference-editor#19920', () => {
	it('moves ArrowDown and ArrowUp into a paragraph containing only an inline widget', async () => {
		const editor = await InlineWidgetTestEditor.create();
		try {
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				const first = writer.createElement('paragraph');
				const widgetParagraph = writer.createElement('paragraph');
				const inlineWidget = writer.createElement('inlineWidget');
				const last = writer.createElement('paragraph');
				writer.insertText('aaa', {}, first, 0);
				writer.append(inlineWidget, widgetParagraph);
				writer.insertText('aaa', {}, last, 0);
				writer.append(first, root);
				writer.append(widgetParagraph, root);
				writer.append(last, root);
				writer.setSelection(writer.createPositionAt(first, 'end'));
			});

			const root = editor.model.getRoot('main')!;
			const first = root.getChild(0) as model.Element;
			const widgetParagraph = root.getChild(1) as model.Element;
			const last = root.getChild(2) as model.Element;

			editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
			expect(editor.model.selection.getFirstPosition()?.parent).toBe(widgetParagraph);
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

			editor.model.change(writer => writer.setSelection(writer.createPositionAt(last, 0)));
			editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
			expect(editor.model.selection.getFirstPosition()?.parent).toBe(widgetParagraph);
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(widgetParagraph.maxOffset);
		} finally {
			await editor.destroy();
		}
	});
});
