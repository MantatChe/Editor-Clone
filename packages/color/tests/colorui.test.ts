// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { FontBackgroundColorUI, FontColorUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('Color UI', () => {
	it('row 10680 / reference-editor#10677 registers sentence-case color dropdown labels', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI, FontBackgroundColorUI]);
		expect(editor.ui.componentFactory.has('fontColor')).toBe(true);
		expect(editor.ui.componentFactory.has('fontBackgroundColor')).toBe(true);
		const foreground = editor.ui.componentFactory.create('fontColor');
		const background = editor.ui.componentFactory.create('fontBackgroundColor');
		foreground.render();
		background.render();
		expect(foreground.element?.querySelector('select')?.getAttribute('aria-label')).toBe('Font color');
		expect(background.element?.querySelector('select')?.getAttribute('aria-label')).toBe('Background color');
		expect(foreground.element?.querySelector('input[type="color"]')).not.toBeNull();
		await editor.destroy();
	});

	it('palette selection executes fontColor command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI]);
		const command = editor.commands.get('fontColor')!;
		const executeSpy = vi.spyOn(command, 'execute');
		const dropdown = editor.ui.componentFactory.create('fontColor');
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select')!;
		select.value = '#ff0000';
		select.dispatchEvent(new Event('change'));
		expect(executeSpy).toHaveBeenCalledWith({ value: '#ff0000' });
		await editor.destroy();
	});

	it('row 13964 / reference-editor#15580: duplicate main and balloon toolbar color controls execute independently', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI, FontBackgroundColorUI]);
		const fontCommand = editor.commands.get('fontColor')!;
		const backgroundCommand = editor.commands.get('fontBackgroundColor')!;
		const fontExecuteSpy = vi.spyOn(fontCommand, 'execute');
		const backgroundExecuteSpy = vi.spyOn(backgroundCommand, 'execute');
		const mainForeground = editor.ui.componentFactory.create('fontColor');
		const balloonForeground = editor.ui.componentFactory.create('fontColor');
		const mainBackground = editor.ui.componentFactory.create('fontBackgroundColor');
		const balloonBackground = editor.ui.componentFactory.create('fontBackgroundColor');

		for (const dropdown of [mainForeground, balloonForeground, mainBackground, balloonBackground]) {
			dropdown.render();
		}

		const mainForegroundSelect = mainForeground.element!.querySelector<HTMLSelectElement>('select')!;
		const balloonForegroundInput = balloonForeground.element!.querySelector<HTMLInputElement>('input[type="color"]')!;
		const mainBackgroundSelect = mainBackground.element!.querySelector<HTMLSelectElement>('select')!;
		const balloonBackgroundInput = balloonBackground.element!.querySelector<HTMLInputElement>('input[type="color"]')!;

		mainForegroundSelect.value = '#ff0000';
		mainForegroundSelect.dispatchEvent(new Event('change'));
		balloonForegroundInput.value = '#123456';
		balloonForegroundInput.dispatchEvent(new Event('change'));
		mainBackgroundSelect.value = '#ffff00';
		mainBackgroundSelect.dispatchEvent(new Event('change'));
		balloonBackgroundInput.value = '#abcdef';
		balloonBackgroundInput.dispatchEvent(new Event('change'));

		expect(fontExecuteSpy).toHaveBeenCalledWith({ value: '#ff0000' });
		expect(fontExecuteSpy).toHaveBeenCalledWith({ value: '#123456' });
		expect(backgroundExecuteSpy).toHaveBeenCalledWith({ value: '#ffff00' });
		expect(backgroundExecuteSpy).toHaveBeenCalledWith({ value: '#abcdef' });
		for (const dropdown of [mainForeground, balloonForeground, mainBackground, balloonBackground]) {
			dropdown.destroy();
		}
		await editor.destroy();
	});

	it('row 11670 / reference-editor#12045: default font and background color controls expose an Automatic option', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI, FontBackgroundColorUI]);
		const fontCommand = editor.commands.get('fontColor')!;
		const backgroundCommand = editor.commands.get('fontBackgroundColor')!;
		const fontExecuteSpy = vi.spyOn(fontCommand, 'execute');
		const backgroundExecuteSpy = vi.spyOn(backgroundCommand, 'execute');
		const foreground = editor.ui.componentFactory.create('fontColor');
		const background = editor.ui.componentFactory.create('fontBackgroundColor');
		foreground.render();
		background.render();

		const foregroundSelect = foreground.element?.querySelector<HTMLSelectElement>('select')!;
		const backgroundSelect = background.element?.querySelector<HTMLSelectElement>('select')!;

		expect(foregroundSelect.options[0]?.textContent).toBe('Automatic');
		expect(foregroundSelect.options[0]?.value).toBe('');
		expect(backgroundSelect.options[0]?.textContent).toBe('Automatic');
		expect(backgroundSelect.options[0]?.value).toBe('');

		foregroundSelect.value = '';
		foregroundSelect.dispatchEvent(new Event('change'));
		backgroundSelect.value = '';
		backgroundSelect.dispatchEvent(new Event('change'));

		expect(fontExecuteSpy).toHaveBeenCalledWith({ value: null });
		expect(backgroundExecuteSpy).toHaveBeenCalledWith({ value: null });
		await editor.destroy();
	});

	it('row 11827 / reference-editor#12277: remove-color option has no redundant tooltip-only button', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI]);
		const foreground = editor.ui.componentFactory.create('fontColor');
		foreground.render();
		const automatic = foreground.element?.querySelector<HTMLOptionElement>('option[value=""]')!;

		expect(automatic.textContent).toBe('Automatic');
		expect(automatic.getAttribute('title')).toBeNull();
		expect(foreground.element?.querySelector('button[aria-label*="Remove"]')).toBeNull();
		await editor.destroy();
	});

	it('row 11861 / reference-editor#12329: native color select keeps arrow-key handling with the focused control', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI]);
		const foreground = editor.ui.componentFactory.create('fontColor');
		foreground.render();
		document.body.appendChild(foreground.element!);
		(foreground as unknown as { focus(): void }).focus();
		const select = foreground.element?.querySelector<HTMLSelectElement>('select')!;
		const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });

		expect(document.activeElement).toBe(select);
		expect(() => select.dispatchEvent(event)).not.toThrow();
		expect(event.defaultPrevented).toBe(false);
		foreground.destroy();
		await editor.destroy();
	});

	it('custom color input executes fontBackgroundColor command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontBackgroundColorUI]);
		const command = editor.commands.get('fontBackgroundColor')!;
		const executeSpy = vi.spyOn(command, 'execute');
		const dropdown = editor.ui.componentFactory.create('fontBackgroundColor');
		dropdown.render();
		const input = dropdown.element?.querySelector<HTMLInputElement>('input[type="color"]')!;
		input.value = '#123456';
		input.dispatchEvent(new Event('change'));
		expect(executeSpy).toHaveBeenCalledWith({ value: '#123456' });
		await editor.destroy();
	});

	it('row 14855 / reference-editor#17069: native color picker applies the final selected color on change', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI]);
		const command = editor.commands.get('fontColor')!;
		const executeSpy = vi.spyOn(command, 'execute');
		const dropdown = editor.ui.componentFactory.create('fontColor');
		dropdown.render();
		const input = dropdown.element?.querySelector<HTMLInputElement>('input[type="color"]')!;

		input.value = '#ff0000';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.value = '#00ff00';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));

		expect(executeSpy).toHaveBeenLastCalledWith({ value: '#00ff00' });
		await editor.destroy();
	});

	it('row 13132 / reference-editor#14299: focused custom color input keeps the picked value before applying', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontBackgroundColorUI]);
		const command = editor.commands.get('fontBackgroundColor')!;
		const executeSpy = vi.spyOn(command, 'execute');
		const dropdown = editor.ui.componentFactory.create('fontBackgroundColor');
		dropdown.render();
		const input = dropdown.element?.querySelector<HTMLInputElement>('input[type="color"]')!;
		input.focus();
		input.value = '';
		input.value = '#abcdef';

		input.dispatchEvent(new Event('change'));

		expect(input.value).toBe('#abcdef');
		expect(executeSpy).toHaveBeenLastCalledWith({ value: '#abcdef' });
		await editor.destroy();
	});

	it('row 13177 / reference-editor#14361: custom color picker controls do not submit an enclosing form', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorUI]);
		const dropdown = editor.ui.componentFactory.create('fontColor');
		const form = document.createElement('form');
		let submits = 0;
		form.addEventListener('submit', event => {
			event.preventDefault();
			submits++;
		});

		dropdown.render();
		form.appendChild(dropdown.element!);
		document.body.appendChild(form);
		const input = dropdown.element?.querySelector<HTMLInputElement>('input[type="color"]')!;
		input.value = '#123456';
		input.dispatchEvent(new Event('change', { bubbles: true }));

		expect(submits).toBe(0);
		for (const button of dropdown.element!.querySelectorAll<HTMLButtonElement>('button')) {
			expect(button.type).toBe('button');
		}

		dropdown.destroy();
		form.remove();
		await editor.destroy();
	});

	it('row 13030 / reference-editor#14129: background palette uses American English gray labels', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontBackgroundColorUI]);
		const background = editor.ui.componentFactory.create('fontBackgroundColor');
		background.render();
		const optionText = [...background.element!.querySelectorAll('option')]
			.map(option => option.textContent ?? '')
			.join(' ');

		expect(optionText).toContain('Gray');
		expect(optionText).not.toMatch(/grey/i);
		await editor.destroy();
	});
});
