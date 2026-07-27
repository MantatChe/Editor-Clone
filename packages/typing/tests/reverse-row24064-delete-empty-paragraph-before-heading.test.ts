// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('reverse row 24064 / tinymce#1301 delete paragraph before heading probe', () => {
	it('deleteContentForward from an empty paragraph before H2 keeps the H2 semantic and does not inject inline styles', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, Typing]);
		editor.model.schema.register('heading2', { inheritAllFrom: '$block' });
		editor.conversion.for('upcast').elementToElement({ model: 'heading2', view: 'h2' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading2', view: 'h2' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading2', view: 'h2' });
		editor.setData('<p></p><h2>Heading</h2><p>Body</p>');
		const root = editor.model.getRoot('main')!;
		const emptyParagraph = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(emptyParagraph, 0)));

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const observers = mountViewObservers(editor, domRoot);
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentForward' });

		expect(editor.getData()).toBe('<h2>Heading</h2><p>Body</p>');
		expect(editor.getData()).not.toContain('<span');
		expect(editor.getData()).not.toContain('style=');
		observers.destroy();
		domRoot.remove();
		await editor.destroy();
	});
});
