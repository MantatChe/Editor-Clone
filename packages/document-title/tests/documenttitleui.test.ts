// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { DocumentTitleUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('DocumentTitleUI', () => {
	it('registers a document title toolbar input', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, DocumentTitleUI]);
		expect(editor.ui.componentFactory.has('documentTitle')).toBe(true);
		const view = editor.ui.componentFactory.create('documentTitle');
		view.render();
		expect(view.element?.querySelector('input[aria-label="Document title"]')).toBeTruthy();
		await editor.destroy();
	});

	it('input value follows the command value', async () => {
		const editor = await TestEditor.create({ documentTitle: { title: 'Initial' } }, [
			ParagraphEditing,
			DocumentTitleUI,
		]);
		const view = editor.ui.componentFactory.create('documentTitle');
		view.render();
		expect(view.element?.querySelector<HTMLInputElement>('input')?.value).toBe('Initial');
		await editor.destroy();
	});

	it('input event executes the documentTitle command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, DocumentTitleUI]);
		const command = editor.commands.get('documentTitle')!;
		const executeSpy = vi.spyOn(command, 'execute');
		const view = editor.ui.componentFactory.create('documentTitle');
		view.render();
		const input = view.element?.querySelector<HTMLInputElement>('input')!;
		input.value = 'From UI';
		input.dispatchEvent(new Event('input'));

		expect(executeSpy).toHaveBeenCalledWith({ title: 'From UI' });
		await editor.destroy();
	});
});
