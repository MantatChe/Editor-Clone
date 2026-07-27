// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { ParagraphEditing, SuperscriptUI, TestEditor } from './_helpers.js';

describe('SuperscriptUI', () => {
	it('registers superscript factory entry as ToggleButtonView', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptUI]);
		expect(editor.ui.componentFactory.has('superscript')).toBe(true);
		const button = editor.ui.componentFactory.create('superscript');
		button.render();
		expect(button.element?.classList.contains('ck-button')).toBe(true);
		expect(button.get('isToggleable')).toBe(true);
		await editor.destroy();
	});

	it('isOn flips when command value flips', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptUI]);
		editor.setData('<p><sup>x</sup></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const button = editor.ui.componentFactory.create('superscript');
		button.render();
		expect(button.get('isOn')).toBe(true);

		editor.execute('superscript');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.get('isOn')).toBe(false);
		await editor.destroy();
	});

	it('click executes superscript command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptUI]);
		editor.setData('<p>hi</p>');
		const command = editor.commands.get('superscript')!;
		const executeSpy = vi.spyOn(command, 'execute');

		const button = editor.ui.componentFactory.create('superscript');
		button.set('isEnabled', true);
		button.render();
		button.element?.click();

		expect(executeSpy).toHaveBeenCalled();
		await editor.destroy();
	});

	it('does not register a default keystroke label', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptUI]);
		const button = editor.ui.componentFactory.create('superscript');
		button.render();
		expect(button.get('tooltip')).toBe('Superscript');
		expect(button.get('keystroke')).toBe('');
		await editor.destroy();
	});
});
