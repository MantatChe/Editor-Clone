// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { ClassicEditor } from '../src/index.js';

describe('row 29775 / tinymce#9793 native spellcheck caret stability', () => {
	let editor: ClassicEditor | null = null;
	let source: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		source?.remove();
		source = null;
	});

	it('enables native spellcheck and keeps the caret after a misspelling and its correction', async () => {
		source = document.createElement('div');
		source.innerHTML = '<p>prefix </p>';
		document.body.appendChild(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Typing],
			toolbar: { items: [] },
			spellcheck: true,
		});
		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		for (const character of 'mispell') {
			editable.dispatchEvent(
				new InputEvent('beforeinput', {
					inputType: 'insertText',
					data: character,
					bubbles: true,
					cancelable: true,
				}),
			);
		}

		expect(editable.getAttribute('spellcheck')).toBe('true');
		expect(editor.getData()).toBe('<p>prefix mispell</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('prefix mispell'.length);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 7), writer.createPositionAt(paragraph, 14)),
			);
		});
		editable.dispatchEvent(
			new InputEvent('beforeinput', {
				inputType: 'insertReplacementText',
				data: 'misspell',
				bubbles: true,
				cancelable: true,
			}),
		);

		expect(editor.getData()).toBe('<p>prefix misspell</p>');
		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('prefix misspell'.length);
	});

	it('configures and updates the complete native text-service attribute set', async () => {
		source = document.createElement('div');
		source.innerHTML = '<p>Text services</p>';
		document.body.appendChild(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			nativeTextServices: {
				spellcheck: true,
				autocorrect: true,
				autocapitalize: 'sentences',
				autocomplete: true,
			},
		});
		const editable = editor.ui.view.editableView.element!;

		expect({
			spellcheck: editable.getAttribute('spellcheck'),
			autocorrect: editable.getAttribute('autocorrect'),
			autocapitalize: editable.getAttribute('autocapitalize'),
			autocomplete: editable.getAttribute('autocomplete'),
		}).toEqual({
			spellcheck: 'true',
			autocorrect: 'on',
			autocapitalize: 'sentences',
			autocomplete: 'on',
		});

		editor.setNativeTextServices({
			spellcheck: false,
			autocorrect: false,
			autocapitalize: 'off',
			autocomplete: false,
		});

		expect({
			spellcheck: editable.getAttribute('spellcheck'),
			autocorrect: editable.getAttribute('autocorrect'),
			autocapitalize: editable.getAttribute('autocapitalize'),
			autocomplete: editable.getAttribute('autocomplete'),
		}).toEqual({
			spellcheck: 'false',
			autocorrect: 'off',
			autocapitalize: 'off',
			autocomplete: 'off',
		});
	});

	it('supports the browser_spellcheck migration alias and an explicit source attribute', async () => {
		source = document.createElement('div');
		source.innerHTML = '<p>Alias</p>';
		document.body.appendChild(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			browser_spellcheck: true,
		});

		expect(editor.ui.view.editableView.element?.getAttribute('spellcheck')).toBe('true');
		await editor.destroy();
		editor = null;

		source = document.createElement('div');
		source.setAttribute('spellcheck', 'true');
		source.innerHTML = '<p>Source</p>';
		document.body.appendChild(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		expect(editor.ui.view.editableView.element?.getAttribute('spellcheck')).toBe('true');
	});
});
