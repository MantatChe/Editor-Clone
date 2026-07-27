// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('ParagraphButton', () => {
	it('registers paragraph factory entry as ToggleButtonView', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('paragraph')).toBe(true);
		const button = editor.ui.componentFactory.create('paragraph');
		button.render();
		expect(button.element?.classList.contains('ck-button')).toBe(true);
		expect(button.get('isToggleable')).toBe(true);
		const svg = button.element?.querySelector('.ck-button__icon svg');
		expect(svg).not.toBeNull();
		expect(svg?.querySelectorAll('path').length).toBeGreaterThan(0);
		await editor.destroy();
	});

	it('isOn when selection is inside a paragraph', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hi</p>');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const command = editor.commands.get('paragraph');
		expect(command?.value).toBe(true);
		await editor.destroy();
	});
});
