// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LIST_MODEL, List } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import { HardBreak } from '@editor-clone/hard-break';
import { Enter } from '@editor-clone/enter';
import { ClassicEditor } from '../src/index.js';

describe('row 29769 / tinymce#9771 linebreak mode with lists', () => {
	let editor: ClassicEditor | null = null;
	let source: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		source?.remove();
		source = null;
	});

	it('uses line breaks in ordinary blocks while Enter, Tab, and double Enter keep list semantics', async () => {
		source = document.createElement('div');
		source.innerHTML = '<p>Alpha</p>';
		document.body.appendChild(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, List, HardBreak, Enter],
			toolbar: { items: [] },
			newline_behavior: 'linebreak',
		});

		let paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
		const paragraphEnter = new KeyboardEvent('keydown', {
			key: 'Enter',
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('keydown', paragraphEnter);

		expect(paragraphEnter.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>Al<br>pha</p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(3);

		editor.setData('<ol><li>One</li><li>Two</li></ol>');
		let list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		let first = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));
		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);

		expect(editor.getData()).toBe('<ol><li>One</li><li></li><li>Two</li></ol>');

		editor.setData('<ol><li>One</li><li>Two</li></ol>');
		list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));
		const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', tab);

		expect(tab.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<ol><li>One<ol><li>Two</li></ol></li></ol>');

		editor.setData('<ul><li>Exit</li></ul>');
		list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		first = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));
		for (let index = 0; index < 2; index++) {
			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			);
		}

		expect(editor.getData()).toBe('<ul><li>Exit</li></ul><p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');
		expect(
			[...editor.model.getRoot('main')!.getChildren()].filter(
				child => child instanceof model.Element && child.name === LIST_MODEL,
			),
		).toHaveLength(1);
	});
});
