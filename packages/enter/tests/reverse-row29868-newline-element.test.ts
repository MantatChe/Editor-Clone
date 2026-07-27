// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter, TestEditor } from './_helpers.js';

class CalloutEditing extends Plugin {
	static override readonly pluginName = 'CalloutEditing';

	override init(): void {
		this.editor.model.schema.register('callout', { inheritAllFrom: 'paragraph' });
		this.editor.conversion.for('upcast').elementToElement({ view: 'aside', model: 'callout' });
		this.editor.conversion.for('dataDowncast').elementToElement({ model: 'callout', view: 'aside' });
		this.editor.conversion.for('editingDowncast').elementToElement({ model: 'callout', view: 'aside' });
	}
}

describe('row 29868 / tinymce#10052: configurable newline element', () => {
	const editors: TestEditor[] = [];

	afterEach(async () => {
		for (const editor of editors.splice(0)) await editor.destroy();
	});

	it('uses an independently configured safe HTML element for the new line', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>abcd</p>',
				enter: { newlineElement: 'div' },
			},
			[Paragraph, Enter],
		);
		editors.push(editor);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<p>ab</p><div>cd</div>');
		expect((editor.model.getRoot('main')!.getChild(1) as model.Element).name).toBe(
			'enterNewlineBlock',
		);
	});

	it('can target a registered semantic block model independently of its view tag', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>notice</p>',
				newlineElement: { model: 'callout' },
			},
			[Paragraph, CalloutEditing, Enter],
		);
		editors.push(editor);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<p>notice</p><aside></aside>');
		expect((editor.model.getRoot('main')!.getChild(1) as model.Element).name).toBe('callout');
	});
});
