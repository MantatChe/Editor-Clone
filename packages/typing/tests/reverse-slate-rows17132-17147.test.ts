// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Enter } from '../../enter/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { dispatchCompositionEvent, dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, Typing, TypingTestEditor } from './_helpers.js';

function keydown(target: HTMLElement, key: string): void {
	target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

describe('reverse Slate rows 17132–17147', () => {
	it('17132 / slate#1314: deleting during composition does not mutate the model', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abc</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
		expect(editor.getData()).toBe('<p>abc</p>');
		dispatchCompositionEvent(domRoot, 'compositionend', '你');
		expect(editor.getData()).toBe('<p>abc你</p>');

		destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});

	it('17133 / slate#1315: committed IME text survives arrow navigation', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionend', '你好');
		keydown(domRoot, 'ArrowRight');

		expect(editor.getData()).toBe('<p>你好</p>');
		destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});

	it('17144 / slate#1340: multi-character composition commit does not crash', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		expect(() => {
			dispatchCompositionEvent(domRoot, 'compositionstart');
			dispatchCompositionEvent(domRoot, 'compositionupdate', '你好世界');
			dispatchCompositionEvent(domRoot, 'compositionend', '你好世界');
		}).not.toThrow();
		expect(editor.getData()).toBe('<p>你好世界</p>');

		destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});

	it('17147 / slate#1345: a prevented Enter key does not create a paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>one</p>' }, [Paragraph, Enter, Typing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.on('keydown', (_event, ...args) => {
			(args[0] as KeyboardEvent).preventDefault();
		});
		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>one</p>');
		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		await editor.destroy();
	});
});
