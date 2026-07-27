// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold } from '../../basic-styles/dist/index.js';
import { Enter } from '../../enter/dist/index.js';
import { insertTextAtSelection } from '../src/insertutils.js';
import { dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, Typing, TypingTestEditor } from './_helpers.js';

describe('reverse Slate rows 17095–17120', () => {
	it('17095 / slate#1248: replacement follows the existing Editor plain-insert contract', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>bold</strong></p>' }, [
			Paragraph,
			Bold,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			);
		});
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'new' });

		expect(editor.getData()).toBe('<p>new</p>');
		destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});

	it('17120 / slate#1285 analogue: an empty paragraph does not crash insertion-attribute lookup', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Bold, Typing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(() => {
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(paragraph, 0));
				insertTextAtSelection(writer, editor.model.selection, 'x');
			});
		}).not.toThrow();
		expect(editor.getData()).toBe('<p>x</p>');
		await editor.destroy();
	});

	it('17108 / slate#1269: splitting a formatted paragraph carries the active mark forward', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>bold</strong></p>' }, [
			Paragraph,
			Bold,
			Enter,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', enter);
		const insert = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'x',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', insert);

		expect(enter.defaultPrevented).toBe(true);
		expect(insert.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p><strong>bold</strong></p><p><strong>x</strong></p>');
		await editor.destroy();
	});

	it('17109 / slate#1270: the macOS command shortcut activates bold for the next character', async () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Bold, Typing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const handled = editor.keystrokes.press(
			new KeyboardEvent('keydown', { key: 'b', metaKey: true, bubbles: true, cancelable: true }),
		);
		expect(handled).toBe(true);
		expect(editor.model.selection.hasAttribute('bold')).toBe(true);
		editor.model.change(writer => insertTextAtSelection(writer, editor.model.selection, 'x'));
		expect(editor.getData()).toBe('<p><strong>x</strong></p>');
		await editor.destroy();
		vi.unstubAllGlobals();
	});
});
