// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { CodeUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('CodeUI', () => {
	it('registers code factory entry as ToggleButtonView', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeUI]);
		expect(editor.ui.componentFactory.has('code')).toBe(true);
		const button = editor.ui.componentFactory.create('code');
		button.render();
		expect(button.element?.classList.contains('ck-button')).toBe(true);
		expect(button.get('isToggleable')).toBe(true);
		await editor.destroy();
	});

	it('isOn flips when command value flips', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeUI]);
		editor.setData('<p><code>x</code></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const button = editor.ui.componentFactory.create('code');
		button.render();
		expect(button.get('isOn')).toBe(true);

		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.get('isOn')).toBe(false);
		await editor.destroy();
	});

	it('click executes code command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeUI]);
		editor.setData('<p>hi</p>');
		const command = editor.commands.get('code')!;
		const executeSpy = vi.spyOn(command, 'execute');

		const button = editor.ui.componentFactory.create('code');
		button.set('isEnabled', true);
		button.render();
		button.element?.click();

		expect(executeSpy).toHaveBeenCalled();
		await editor.destroy();
	});

	it('does not register a default keystroke label', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeUI]);
		const button = editor.ui.componentFactory.create('code');
		button.render();
		expect(button.get('tooltip')).toBe('Code');
		expect(button.get('keystroke')).toBe('');
		await editor.destroy();
	});
});
