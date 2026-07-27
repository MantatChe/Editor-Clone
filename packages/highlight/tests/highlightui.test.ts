// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { HighlightUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('Highlight UI', () => {
	it('registers a compact highlight dropdown', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightUI]);
		expect(editor.ui.componentFactory.has('highlight')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('highlight');
		dropdown.render();
		expect(dropdown.element?.querySelector('select')?.getAttribute('aria-label')).toBe('Highlight');
		expect(dropdown.element?.querySelector('option[value="yellowMarker"]')?.textContent).toBe('Yellow marker');
		await editor.destroy();
	});

	it('select change executes highlight command with the selected model value', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightUI]);
		const command = editor.commands.get('highlight')!;
		const executeSpy = vi.spyOn(command, 'execute');
		const dropdown = editor.ui.componentFactory.create('highlight');
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select')!;
		select.value = 'greenMarker';
		select.dispatchEvent(new Event('change'));
		expect(executeSpy).toHaveBeenCalledWith({ value: 'greenMarker' });
		await editor.destroy();
	});

	it('row 9650 / reference-editor#9174: remove-highlight option follows disabled highlight command state', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightUI]);
		const command = editor.commands.get('highlight')!;
		const dropdown = editor.ui.componentFactory.create('highlight');
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select')!;

		command.forceDisabled('row-9650');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(select.disabled).toBe(true);
		expect(select.querySelector('option[value=""]')?.textContent).toBe('No highlight');
		await editor.destroy();
	});

	it('row 11815 / reference-editor#12265: remove-highlight option clears the active highlight instead of reapplying it', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightUI]);
		editor.setData('<p>marked</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('highlight', { value: 'yellowMarker' });
		const highlightedParagraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(highlightedParagraph)));
		const dropdown = editor.ui.componentFactory.create('highlight');
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select')!;

		select.value = '';
		select.dispatchEvent(new Event('change'));

		expect(editor.getData()).toBe('<p>marked</p>');
		dropdown.destroy();
		await editor.destroy();
	});
});
