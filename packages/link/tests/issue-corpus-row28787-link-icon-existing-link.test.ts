// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing, LinkUI } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28787 / tinymce#7245', () => {
	it('opens the link dialog when an existing link is selected', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, LinkUI]);
		editor.setData('<p><a href="https://example.test">existing</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 3)));
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;
		linkUI.openDialog();
		expect(linkUI.formView.isOpen()).toBe(true);
		expect(linkUI.formView.element?.querySelector('input[aria-label="Link URL"]')).toBeTruthy();
		linkUI.formView.close();
		await editor.destroy();
	});
});
