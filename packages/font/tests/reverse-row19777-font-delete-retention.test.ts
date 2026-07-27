// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';
import { Enter } from '../../enter/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { FontFamilyEditing, FontSizeEditing, Paragraph, TestEditor } from './_helpers.js';

function mountViewObservers(editor: Editor, domRoot: HTMLElement): () => void {
	const viewDoc = editor.editing.view;
	const converter = new view.DomConverter(viewDoc);
	const renderer = new view.Renderer(converter, viewDoc);
	viewDoc.attachRenderer(renderer);
	renderer.attachTo(domRoot);
	const observers = [
		new view.KeyObserver(viewDoc),
		new view.CompositionObserver(viewDoc, renderer),
		new view.InputObserver(viewDoc, converter),
	];
	for (const observer of observers) {
		viewDoc.addObserver(observer);
		observer.observe(domRoot);
	}
	editor.editing.forceRender();
	return () => observers.forEach(observer => observer.destroy());
}

function dispatchInput(domRoot: HTMLElement, inputType: string, data: string | null = null): void {
	const event = new InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true });
	if (event.inputType !== inputType) Object.defineProperty(event, 'inputType', { value: inputType, configurable: true });
	domRoot.dispatchEvent(event);
}

describe('issue corpus row 16140 / reference-editor#19777', () => {
	it('retains font family and size after clearing a newly split line with Backspace', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Enter, Typing, FontFamilyEditing, FontSizeEditing]);
		const domRoot = document.createElement('div');
		document.body.append(domRoot);
		const destroyObservers = mountViewObservers(editor, domRoot);
		try {
			editor.setData('<p>First</p>');
			const first = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(first)));
			editor.execute('fontFamily', { value: 'Helvetica' });
			editor.execute('fontSize', { value: '20px' });
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));
			editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

			dispatchInput(domRoot, 'insertText', 'abc');
			dispatchInput(domRoot, 'deleteContentBackward');
			dispatchInput(domRoot, 'deleteContentBackward');
			dispatchInput(domRoot, 'deleteContentBackward');
			dispatchInput(domRoot, 'insertText', 'x');

			const output = editor.getData();
			expect(output).toContain('font-family: Helvetica');
			expect(output).toContain('font-size: 20px');
			expect(output).toContain('>x</span>');
		} finally {
			destroyObservers();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
