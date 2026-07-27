// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontBackgroundColorUI, FontColorUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('row 29773 / tinymce#9788 CSS variables in color maps', () => {
	it('renders and applies exact CSS custom-property tokens from both color palettes', async () => {
		const editor = await TestEditor.create(
			{
				color: {
					fontColor: {
						options: [
							{ title: 'Black', model: 'var(--black)' },
							{ title: 'Brand', model: 'var(--brand-fg, #123456)' },
						],
					},
					fontBackgroundColor: {
						options: [{ title: 'Surface', model: 'var(--brand-bg)' }],
					},
				},
			},
			[ParagraphEditing, FontColorUI, FontBackgroundColorUI],
		);
		editor.setData('<p>Variable theme</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		const foreground = editor.ui.componentFactory.create('fontColor');
		const background = editor.ui.componentFactory.create('fontBackgroundColor');
		foreground.render();
		background.render();
		const foregroundSelect = foreground.element!.querySelector<HTMLSelectElement>('select')!;
		const backgroundSelect = background.element!.querySelector<HTMLSelectElement>('select')!;

		expect([...foregroundSelect.options].map(option => [option.textContent, option.value])).toEqual([
			['Automatic', ''],
			['Black', 'var(--black)'],
			['Brand', 'var(--brand-fg, #123456)'],
		]);
		expect([...backgroundSelect.options].map(option => [option.textContent, option.value])).toEqual([
			['Automatic', ''],
			['Surface', 'var(--brand-bg)'],
		]);

		foregroundSelect.value = 'var(--black)';
		foregroundSelect.dispatchEvent(new Event('change'));
		backgroundSelect.value = 'var(--brand-bg)';
		backgroundSelect.dispatchEvent(new Event('change'));

		const formatted = paragraph.getChild(0) as model.Text;
		expect(formatted.getAttribute('fontColor')).toBe('var(--black)');
		expect(formatted.getAttribute('fontBackgroundColor')).toBe('var(--brand-bg)');
		expect(editor.getData()).toBe(
			'<p><span style="background-color: var(--brand-bg)"><span style="color: var(--black)">Variable theme</span></span></p>',
		);
		await editor.destroy();
	});
});
