// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../../classic-editor/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { Details } from '../src/index.js';

describe('reverse row 29789 / tinymce#9818 Korean accordion-summary input', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('commits Korean IME text into the editable summary without replacing its DOM', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Details, Typing],
			toolbar: { items: [] },
			initialData: '<details><summary>Accordion summary⋯</summary><p>Body</p></details>',
		});

		const details = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const summary = details.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(summary, 'end')));
		editor.editing.forceRender();

		const summaryDom =
			editor.ui.view.editableView.element!.querySelector<HTMLElement>('summary.editor-details__summary')!;
		summaryDom.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
		summaryDom.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, data: 'hangug-eo' }));
		summaryDom.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '한국어' }));
		summaryDom.dispatchEvent(
			new InputEvent('beforeinput', {
				bubbles: true,
				cancelable: true,
				inputType: 'insertText',
				data: '한국어',
			}),
		);
		editor.editing.forceRender();

		expect(summary.childCount).toBe(1);
		expect((summary.getChild(0) as model.Text).data).toBe('Accordion summary⋯한국어');
		expect(details.getChild(1)).toMatchObject({ name: 'detailsContent' });
		expect(editor.getData()).toBe(
			'<details><summary>Accordion summary⋯한국어</summary><p>Body</p></details>',
		);
		expect(summaryDom.textContent).toBe('Accordion summary⋯한국어');
		expect(summaryDom.innerHTML).not.toContain('&nbsp;');
	});
});
