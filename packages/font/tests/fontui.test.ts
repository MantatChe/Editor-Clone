// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyUI, FontSizeUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('Font UI', () => {
	it('row 10680 / reference-editor#10677 registers sentence-case font dropdown labels', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontFamilyUI, FontSizeUI]);
		expect(editor.ui.componentFactory.has('fontFamily')).toBe(true);
		expect(editor.ui.componentFactory.has('fontSize')).toBe(true);
		const family = editor.ui.componentFactory.create('fontFamily');
		const size = editor.ui.componentFactory.create('fontSize');
		family.render();
		size.render();
		expect(family.element?.querySelector('select')?.getAttribute('aria-label')).toBe('Font family');
		expect(size.element?.querySelector('select')?.getAttribute('aria-label')).toBe('Font size');
		await editor.destroy();
	});

	it('dropdown value follows command value', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontFamilyUI]);
		editor.setData('<p><span style="font-family: Georgia, serif">x</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const dropdown = editor.ui.componentFactory.create('fontFamily');
		dropdown.render();
		expect(dropdown.get('value')).toBe('Georgia, serif');
		expect(dropdown.element?.querySelector<HTMLSelectElement>('select')?.value).toBe('Georgia, serif');
		await editor.destroy();
	});

	it('row 19858/19865: clearing data resets the font toolbar state before reuse', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontFamilyUI, FontSizeUI]);
		editor.setData('<p><span style="font-size: 20px">styled</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const dropdown = editor.ui.componentFactory.create('fontSize');
		dropdown.render();
		expect(dropdown.get('value')).toBe('20px');

		editor.setData('');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.commands.get('fontSize')?.value).toBeNull();
		expect(dropdown.get('value')).toBe('');
		expect(() => {
			const select = dropdown.element?.querySelector<HTMLSelectElement>('select')!;
			select.value = '20px';
			select.dispatchEvent(new Event('change'));
		}).not.toThrow();

		dropdown.destroy();
		await editor.destroy();
	});

	it('row 5602 exposes font family and size as dropdowns whose visible value follows the selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontFamilyUI, FontSizeUI]);
		editor.setData('<p><span style="font-family: Georgia, serif;font-size: 20px">styled</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const family = editor.ui.componentFactory.create('fontFamily');
		const size = editor.ui.componentFactory.create('fontSize');
		family.render();
		size.render();

		expect(family.element?.querySelector('button')).toBeNull();
		expect(size.element?.querySelector('button')).toBeNull();
		expect(family.element?.querySelector<HTMLSelectElement>('select')?.value).toBe('Georgia, serif');
		expect(size.element?.querySelector<HTMLSelectElement>('select')?.value).toBe('20px');
		await editor.destroy();
	});

	it('row 11695 / reference-editor#12083: quoted Word font-family option matches pasted quoted CSS value', async () => {
		const editor = await TestEditor.create({ font: { family: { options: ['"Georgia", serif'] } } }, [
			ParagraphEditing,
			FontFamilyUI,
		]);
		editor.setData('<p><span style="font-family:&quot;Georgia&quot;,serif">x</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const dropdown = editor.ui.componentFactory.create('fontFamily');
		dropdown.render();
		expect(dropdown.get('value')).toBe('"Georgia",serif');
		expect(dropdown.element?.querySelector<HTMLSelectElement>('select')?.value).toBe('"Georgia",serif');
		await editor.destroy();
	});

	it('select change executes fontSize command with the selected model value', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontSizeUI]);
		const command = editor.commands.get('fontSize')!;
		const executeSpy = vi.spyOn(command, 'execute');

		const dropdown = editor.ui.componentFactory.create('fontSize');
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select')!;
		select.value = '20px';
		select.dispatchEvent(new Event('change'));

		expect(executeSpy).toHaveBeenCalledWith({ value: '20px' });
		await editor.destroy();
	});

	it('row 12516 / reference-editor#13250: font dropdown options expose selected state for screen readers', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontSizeUI]);
		const dropdown = editor.ui.componentFactory.create('fontSize');
		dropdown.render();
		dropdown.set('value', '20px');
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select[aria-label="Font size"]')!;
		const selected = select.querySelector<HTMLOptionElement>('option[value="20px"]')!;
		const unselected = [...select.options].filter(option => option !== selected);

		expect(selected.getAttribute('aria-selected')).toBe('true');
		expect(unselected.every(option => option.getAttribute('aria-selected') === 'false')).toBe(true);
		await editor.destroy();
	});
});
