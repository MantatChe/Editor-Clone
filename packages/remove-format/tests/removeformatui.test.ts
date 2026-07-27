// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ParagraphEditing, RemoveFormat, TestEditor } from './_helpers.js';

describe('RemoveFormatUI', () => {
	it('registers a compact toolbar button bound to the command', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, RemoveFormat]);
		const button = editor.ui.componentFactory.create('removeFormat');
		button.render();
		document.body.appendChild(button.element!);

		expect(button.element!.getAttribute('aria-label')).toBe('Remove format');
		expect(button.element!.getAttribute('aria-disabled')).toBe('true');

		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.element!.getAttribute('aria-disabled')).toBeNull();

		button.fire('execute');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>x</p>');

		button.destroy();
		await editor.destroy();
	});
});
