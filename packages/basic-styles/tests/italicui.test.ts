// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ItalicUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('ItalicUI', () => {
	it('registers italic factory entry as ToggleButtonView', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicUI]);
		expect(editor.ui.componentFactory.has('italic')).toBe(true);
		const button = editor.ui.componentFactory.create('italic');
		button.render();
		expect(button.element?.classList.contains('ck-button')).toBe(true);
		expect(button.get('isToggleable')).toBe(true);
		await editor.destroy();
	});

	it('isOn flips when command value flips', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicUI]);
		editor.setData('<p><em>x</em></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const button = editor.ui.componentFactory.create('italic');
		button.render();
		expect(button.get('isOn')).toBe(true);

		editor.execute('italic');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.get('isOn')).toBe(false);
		await editor.destroy();
	});

	it('click executes italic command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicUI]);
		editor.setData('<p>hi</p>');
		const command = editor.commands.get('italic')!;
		const executeSpy = vi.spyOn(command, 'execute');

		const button = editor.ui.componentFactory.create('italic');
		button.set('isEnabled', true);
		button.render();
		button.element?.click();

		expect(executeSpy).toHaveBeenCalled();
		await editor.destroy();
	});

	it('displays keystroke shortcut in tooltip', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ItalicUI]);
		const button = editor.ui.componentFactory.create('italic');
		button.render();
		expect(String(button.get('tooltip'))).toContain(getEnvKeystroke('Ctrl+I'));
		await editor.destroy();
	});
});
