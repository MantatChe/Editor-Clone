// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { model } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

/**
 * `_insertExtendText` + bold attribute downcast (`writer.wrap`) rebuild a fresh
 * ViewText AND a fresh `<strong>` AttributeElement on every keystroke into a
 * bold run. Without DOM-slot reuse the painted `<strong>` is replaced each
 * frame, splitting the paragraph into multiple DOM text nodes (`#text("d")`,
 * `#text("wd")`, …) and losing the native caret.
 *
 * This guards both: the `<strong>` keeps its DOM identity AND the inner
 * `#text` keeps its DOM identity across multiple keystrokes.
 */
describe('P0-S12 regression — bold-extending text preserves DOM identity', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('mutates the existing <strong>#text in place across multiple inserts', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p>ab<strong>c</strong>de</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		const initialStrong = editable.querySelector('strong')!;
		const initialBoldText = initialStrong.firstChild as Text;
		expect(initialBoldText.data).toBe('c');

		// Caret inside the bold run, after the 'c'. Pending bold ensures
		// the plainInsert path inherits bold and extends the existing run.
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 3));
			writer.setSelectionAttribute('bold', true);
		});

		for (const ch of ['X', 'Y', 'Z']) {
			const liveStrong = editable.querySelector('strong')!;
			const liveText = liveStrong.firstChild as Text;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ch,
				targetRange: {
					start: liveText.data.length,
					end: liveText.data.length,
					textNode: liveText,
				},
			});
		}

		// DOM identity must be preserved across the keystrokes.
		const finalStrong = editable.querySelector('strong')!;
		const finalBoldText = finalStrong.firstChild as Text;
		expect(finalStrong).toBe(initialStrong);
		expect(finalBoldText).toBe(initialBoldText);
		expect(finalBoldText.data).toBe('cXYZ');

		// Paragraph still has exactly three children: text "ab", <strong>, text "de".
		const p = editable.querySelector('p')!;
		const tagShape = [...p.childNodes].map(n =>
			n.nodeType === 1 ? (n as HTMLElement).tagName.toLowerCase() : '#text',
		);
		expect(tagShape).toEqual(['#text', 'strong', '#text']);
		expect(p.textContent).toBe('abcXYZde');
	});
});
