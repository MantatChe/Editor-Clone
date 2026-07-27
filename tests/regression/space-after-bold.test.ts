// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { view } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('P0-S12 regression — space with bold at plain-text boundary', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('keeps the caret at paragraph end after typing a space', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p><strong>hello</strong> world</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			writer.setSelectionAttribute('bold', true);
		});
		editor.editing.forceRender();

		const textNodes = [...editable.querySelector('p')!.childNodes].filter(n => n.nodeType === 3) as Text[];
		const plain = textNodes[textNodes.length - 1]!;
		const caret = plain.data.length;

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: ' ',
			targetRange: { start: caret, end: caret, textNode: plain },
		});

		// Mirror the browser: a stale native caret must not pull the model back.
		const domConverter = (editor as unknown as { _domConverter: view.DomConverter })._domConverter;
		const selObserver = new view.SelectionObserver(editor.editing.view, domConverter);
		editor.editing.view.addObserver(selObserver);
		selObserver.observe(editable);
		window.getSelection()!.setBaseAndExtent(plain, 3, plain, 3);
		await new Promise<void>(resolve => queueMicrotask(() => resolve()));

		expect(editor.getData()).toBe('<p><strong>hello</strong> world<strong> </strong></p>');

		const viewP = editor.editing.view.getRoot('main')!.getChild(0)!;
		expect([...viewP.getChildren()].map(c => c.name ?? c.data)).toEqual([
			'strong',
			' world',
			// Trailing space carries the pending bold attribute → wrapped in
			// its own `<strong>` (matches the `getData()` assertion above).
			'strong',
		]);
		expect(editable.querySelector('p')!.textContent).toBe('hello world ');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(12);

		selObserver.destroy();
	});
});
