// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';
import { Enter } from '../../enter/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { FontFamilyEditing, Paragraph, TestEditor } from './_helpers.js';

function mount(editor: Editor, root: HTMLElement): () => void {
	const viewDocument = editor.editing.view;
	const converter = new view.DomConverter(viewDocument);
	const renderer = new view.Renderer(converter, viewDocument);
	viewDocument.attachRenderer(renderer);
	renderer.attachTo(root);
	const observers = [
		new view.KeyObserver(viewDocument),
		new view.CompositionObserver(viewDocument, renderer),
		new view.InputObserver(viewDocument, converter),
	];
	for (const observer of observers) {
		viewDocument.addObserver(observer);
		observer.observe(root);
	}
	editor.editing.forceRender();
	return () => observers.forEach(observer => observer.destroy());
}

function beforeInput(root: HTMLElement, inputType: string): void {
	const event = new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true });
	if (event.inputType !== inputType) {
		Object.defineProperty(event, 'inputType', { value: inputType, configurable: true });
	}
	root.dispatchEvent(event);
}

describe('issue corpus row 27631 / tinymce#5139', () => {
	it('preserves inline font style after Enter twice and Backspace removes the empty paragraph', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Enter, Typing, FontFamilyEditing]);
		const domRoot = document.createElement('div');
		document.body.append(domRoot);
		const destroyObservers = mount(editor, domRoot);

		try {
			editor.setData('<p>Line 3</p>');
			const first = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(writer.createRangeIn(first));
			});
			editor.execute('fontFamily', { value: 'Arial Black' });
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

			for (let i = 0; i < 2; i++) {
				editor.editing.view.fire(
					'keydown',
					new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
				);
			}
			beforeInput(domRoot, 'deleteContentBackward');

			const output = editor.getData();
			expect(output).toContain('font-family: Arial Black');
		} finally {
			destroyObservers();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
