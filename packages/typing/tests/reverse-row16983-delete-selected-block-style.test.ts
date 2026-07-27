// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph, Typing, TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

class HeadingFixture extends Plugin {
	static override readonly pluginName = 'Row16983HeadingFixture';

	override init(): void {
		this.editor.model.schema.register('heading1', { inheritAllFrom: '$block' });
		this.editor.conversion.for('upcast').elementToElement({ view: 'h1', model: 'heading1' });
		this.editor.conversion.for('dataDowncast').elementToElement({ model: 'heading1', view: 'h1' });
		this.editor.conversion.for('editingDowncast').elementToElement({ model: 'heading1', view: 'h1' });
	}
}

describe('issue corpus row 16983 / slate#1021', () => {
	it('does not transfer the deleted block style to the following block', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Typing, HeadingFixture]);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				writer.remove(writer.createRangeIn(root));
				const heading = writer.createElement('heading1');
				const paragraph = writer.createElement('paragraph');
				writer.insertText('Heading', {}, heading, 0);
				writer.insertText('Next', {}, paragraph, 0);
				writer.append(heading, root);
				writer.append(paragraph, root);
				writer.setSelection(writer.createRangeIn(heading));
			});

			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

			const root = editor.model.getRoot('main')!;
			expect((root.getChild(1) as model.Element).name).toBe('paragraph');
			expect(((root.getChild(1) as model.Element).getChild(0) as model.Text).data).toBe('Next');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
