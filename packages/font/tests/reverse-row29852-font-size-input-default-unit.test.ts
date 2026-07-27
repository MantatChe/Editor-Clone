// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontSizeUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('row 29852 / tinymce#10005: font size input default unit', () => {
	it('appends the configured default unit when a user commits a numeric font size', async () => {
		const editor = await TestEditor.create(
			{
				font: {
					size: {
						defaultUnit: 'px',
					},
				},
			},
			[ParagraphEditing, FontSizeUI],
		);
		editor.setData('<p>Resize me</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		const inputView = editor.ui.componentFactory.create('fontsizeinput');
		inputView.render();
		const input = inputView.element!.querySelector<HTMLInputElement>(
			'input[aria-label="Font size"]',
		)!;
		input.value = '18';
		input.dispatchEvent(new Event('change', { bubbles: true }));

		expect(input.value).toBe('18px');
		expect(input.getAttribute('aria-invalid')).toBe('false');
		expect((paragraph.getChild(0) as model.Text).getAttribute('fontSize')).toBe('18px');
		expect(editor.getData()).toBe('<p><span style="font-size: 18px">Resize me</span></p>');
		await editor.destroy();
	});

	it('supports another safe CSS unit and commits it with Enter through the camel-case API', async () => {
		const editor = await TestEditor.create(
			{
				font: {
					size: {
						input: {
							defaultUnit: 'pt',
						},
					},
				},
			},
			[ParagraphEditing, FontSizeUI],
		);
		editor.setData('<p>Point size</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		const inputView = editor.ui.componentFactory.create('fontSizeInput');
		inputView.render();
		const input = inputView.element!.querySelector<HTMLInputElement>('input')!;
		input.value = '12.5';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: 'Enter',
				bubbles: true,
				cancelable: true,
			}),
		);

		expect(input.value).toBe('12.5pt');
		expect((paragraph.getChild(0) as model.Text).getAttribute('fontSize')).toBe('12.5pt');
		await editor.destroy();
	});

	it('keeps an invalid draft visible and does not clear existing formatting', async () => {
		const editor = await TestEditor.create(
			{ font: { size: { defaultUnit: 'px' } } },
			[ParagraphEditing, FontSizeUI],
		);
		editor.setData('<p><span style="font-size: 20px">Keep size</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		const inputView = editor.ui.componentFactory.create('fontsizeinput');
		inputView.render();
		const input = inputView.element!.querySelector<HTMLInputElement>('input')!;
		input.value = 'not-a-size';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));

		expect(input.value).toBe('not-a-size');
		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect((paragraph.getChild(0) as model.Text).getAttribute('fontSize')).toBe('20px');
		await editor.destroy();
	});
});
