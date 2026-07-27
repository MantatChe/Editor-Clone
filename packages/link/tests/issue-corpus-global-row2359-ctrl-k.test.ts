// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkUI } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 2359 / reference-editor#4744', () => {
	it('opens the link dialog from Ctrl+K for a selected text range', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>linkable text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRange(
			writer.createPositionAt(paragraph, 0),
			writer.createPositionAt(paragraph, 8),
		)));
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;
		linkUI.formView.render();
		document.body.append(linkUI.formView.element!);
		editor.commands.get('link')!.refresh();

		const handled = editor.keystrokes.press(
			new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }),
		);

		expect(handled).toBe(true);
		expect(linkUI.formView.isOpen()).toBe(true);
		expect(linkUI.formView.element!.querySelector('input[aria-label="Link URL"]')).toBeTruthy();
		await editor.destroy();
	});
});
