// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontBackgroundColorUI, FontColorUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('row 29848 / tinymce#9995: separate CSS-variable color palettes', () => {
	it('keeps foreground and background variable sets independent and applies their exact tokens', async () => {
		const editor = await TestEditor.create(
			{
				color: {
					fontColor: {
						options: [
							{ title: 'Default text', model: null },
							{ title: 'Brand text', model: 'var(--theme-fg-brand, #112233)' },
						],
					},
					fontBackgroundColor: {
						options: [
							{ title: 'No fill', model: null },
							{ title: 'Brand surface', model: 'var(--theme-bg-brand, #ddeeff)' },
						],
					},
				},
			},
			[ParagraphEditing, FontColorUI, FontBackgroundColorUI],
		);
		editor.setData('<p>Theme me</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		const foreground = editor.ui.componentFactory.create('fontColor');
		const background = editor.ui.componentFactory.create('fontBackgroundColor');
		foreground.render();
		background.render();
		const foregroundSelect = foreground.element!.querySelector<HTMLSelectElement>('select')!;
		const backgroundSelect = background.element!.querySelector<HTMLSelectElement>('select')!;

		expect([...foregroundSelect.options].map(option => option.value)).toEqual([
			'',
			'var(--theme-fg-brand, #112233)',
		]);
		expect([...backgroundSelect.options].map(option => option.value)).toEqual([
			'',
			'var(--theme-bg-brand, #ddeeff)',
		]);

		foregroundSelect.value = 'var(--theme-fg-brand, #112233)';
		foregroundSelect.dispatchEvent(new Event('change'));
		backgroundSelect.value = 'var(--theme-bg-brand, #ddeeff)';
		backgroundSelect.dispatchEvent(new Event('change'));

		const formatted = paragraph.getChild(0) as model.Text;
		expect(formatted.getAttribute('fontColor')).toBe('var(--theme-fg-brand, #112233)');
		expect(formatted.getAttribute('fontBackgroundColor')).toBe('var(--theme-bg-brand, #ddeeff)');
		await editor.destroy();
	});
});
