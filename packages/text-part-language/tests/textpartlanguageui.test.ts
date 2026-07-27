// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { ParagraphEditing, TestEditor, TextPartLanguageUI } from './_helpers.js';

const LANGUAGE_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M2 4h16v2H2zM4 9h12v2H4zM6 14h8v2H6z"/></svg>';

describe('TextPartLanguageUI', () => {
	it('registers a native text language dropdown', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageUI]);
		expect(editor.ui.componentFactory.has('textPartLanguage')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('textPartLanguage');
		dropdown.render();
		const select = dropdown.element?.querySelector(
			'select[aria-label="Text language"]',
		) as HTMLSelectElement | null;
		expect(select).toBeTruthy();
		expect([...select!.options].map(option => option.value)).toContain('fr');
		expect([...select!.options].map(option => option.value)).toContain('ar');
		await editor.destroy();
	});

	it('row 13521 / reference-editor#14879: can render a configured icon instead of a long visible label', async () => {
		const editor = await TestEditor.create(
			{
				textPartLanguage: {
					icon: LANGUAGE_ICON,
				},
			},
			[ParagraphEditing, TextPartLanguageUI],
		);

		const dropdown = editor.ui.componentFactory.create('textPartLanguage');
		dropdown.render();

		expect(dropdown.element?.querySelector('.ck-icon svg')).toBeTruthy();
		expect(dropdown.element?.textContent).not.toContain('Choose language');
		expect(dropdown.element?.querySelector('select')?.getAttribute('aria-label')).toBe('Text language');
		await editor.destroy();
	});

	it('dropdown value follows the command value', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageUI]);
		editor.setData('<p><span lang="fr" dir="ltr">bonjour</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const dropdown = editor.ui.componentFactory.create('textPartLanguage');
		dropdown.render();
		expect(dropdown.get('value')).toEqual({ language: 'fr', dir: 'ltr' });
		expect(dropdown.element?.querySelector<HTMLSelectElement>('select')?.value).toBe('fr');
		await editor.destroy();
	});

	it('select change executes the language command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, TextPartLanguageUI]);
		const command = editor.commands.get('textPartLanguage')!;
		const executeSpy = vi.spyOn(command, 'execute');

		const dropdown = editor.ui.componentFactory.create('textPartLanguage');
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select')!;
		select.value = 'he';
		select.dispatchEvent(new Event('change'));

		expect(executeSpy).toHaveBeenCalledWith({ language: 'he' });
		await editor.destroy();
	});
});
