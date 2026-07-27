// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ParagraphEditing, TestEditor, UnderlineUI } from './_helpers.js';

describe('UnderlineUI', () => {
	it('registers underline factory entry as ToggleButtonView', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineUI]);
		expect(editor.ui.componentFactory.has('underline')).toBe(true);
		const button = editor.ui.componentFactory.create('underline');
		button.render();
		expect(button.element?.classList.contains('ck-button')).toBe(true);
		expect(button.get('isToggleable')).toBe(true);
		await editor.destroy();
	});

	it('isOn flips when command value flips', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineUI]);
		editor.setData('<p><u>x</u></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const button = editor.ui.componentFactory.create('underline');
		button.render();
		expect(button.get('isOn')).toBe(true);

		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.get('isOn')).toBe(false);
		await editor.destroy();
	});

	it('click executes underline command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineUI]);
		editor.setData('<p>hi</p>');
		const command = editor.commands.get('underline')!;
		const executeSpy = vi.spyOn(command, 'execute');

		const button = editor.ui.componentFactory.create('underline');
		button.set('isEnabled', true);
		button.render();
		button.element?.click();

		expect(executeSpy).toHaveBeenCalled();
		await editor.destroy();
	});

	it('displays keystroke shortcut in tooltip', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineUI]);
		const button = editor.ui.componentFactory.create('underline');
		button.render();
		expect(String(button.get('tooltip'))).toContain(getEnvKeystroke('Ctrl+U'));
		await editor.destroy();
	});
});
