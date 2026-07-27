// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { getEnvKeystroke } from '@editor-clone/utils';
import { BoldEditing, BoldUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('BoldUI', () => {
	it('registers bold factory entry as ToggleButtonView', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldUI]);
		expect(editor.ui.componentFactory.has('bold')).toBe(true);
		const button = editor.ui.componentFactory.create('bold');
		button.render();
		expect(button.element?.classList.contains('ck-button')).toBe(true);
		expect(button.get('isToggleable')).toBe(true);
		await editor.destroy();
	});

	it('isOn flips when command value flips', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldUI]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const button = editor.ui.componentFactory.create('bold');
		button.render();
		expect(button.get('isOn')).toBe(true);

		editor.execute('bold');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.get('isOn')).toBe(false);
		await editor.destroy();
	});

	it('click executes bold command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldUI]);
		editor.setData('<p>hi</p>');
		const command = editor.commands.get('bold')!;
		const executeSpy = vi.spyOn(command, 'execute');

		const button = editor.ui.componentFactory.create('bold');
		button.set('isEnabled', true);
		button.render();
		button.element?.click();

		expect(executeSpy).toHaveBeenCalled();
		await editor.destroy();
	});

	it('keeps the selected text available for Bold when toolbar mousedown precedes click (#555)', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, BoldUI]);
		editor.setData('<p>hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, 4)),
			);
		});

		const button = editor.ui.componentFactory.create('bold');
		button.set('isEnabled', true);
		button.render();
		const mouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		button.element?.dispatchEvent(mouseDown);
		button.element?.click();

		expect(mouseDown.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>h<strong>ell</strong>o</p>');
		await editor.destroy();
	});

	it('displays keystroke shortcut in tooltip', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldUI]);
		const button = editor.ui.componentFactory.create('bold');
		button.render();
		expect(String(button.get('tooltip'))).toContain(getEnvKeystroke('Ctrl+B'));
		await editor.destroy();
	});
});
