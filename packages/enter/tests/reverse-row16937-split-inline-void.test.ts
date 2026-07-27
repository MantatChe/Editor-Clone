// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Enter, TestEditor } from './_helpers.js';

class InlineVoidFixture extends Plugin {
	static override readonly pluginName = 'InlineVoidFixture';

	override init(): void {
		this.editor.model.schema.register('inlineVoid', { inheritAllFrom: '$inlineObject', allowIn: '$block' });
	}
}

describe('issue corpus row 16937 / slate#941', () => {
	it('does not duplicate an inline void object when Enter splits before it', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Enter, InlineVoidFixture]);
		try {
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => {
				writer.remove(writer.createRangeIn(root));
				const paragraph = writer.createElement('paragraph');
				const inlineVoid = writer.createElement('inlineVoid');
				writer.insertText('A', {}, paragraph, 0);
				writer.insert(inlineVoid, paragraph, 1);
				writer.insertText('B', {}, paragraph, 2);
				writer.append(paragraph, root);
				writer.setSelection(writer.createPositionAt(paragraph, 1));
			});

			const event = new InputEvent('beforeinput', { inputType: 'insertParagraph', bubbles: true, cancelable: true });
			editor.editing.view.fire('beforeinput', event);

			const inlineVoids = [...root.getChildren()]
				.filter((node): node is model.Element => node instanceof model.Element)
				.flatMap(block => [...block.getChildren()])
				.filter((node): node is model.Element => node instanceof model.Element && node.name === 'inlineVoid');
			expect(event.defaultPrevented).toBe(true);
			expect(inlineVoids).toHaveLength(1);
		} finally {
			await editor.destroy();
		}
	});
});
