// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkEditing, LinkUI } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 2283 / reference-editor#4733', () => {
	it('selects the existing URL when the link panel opens', async () => {
		const editor = await TestEditor.create({}, [LinkEditing, LinkUI]);
		editor.setData('<p><a href="https://example.com/docs">linked text</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRange(
			writer.createPositionAt(paragraph, 0),
			writer.createPositionAt(paragraph, 11),
		)));

		const linkUI = editor.plugins.get('LinkUI') as LinkUI;
		linkUI.formView.render();
		document.body.append(linkUI.formView.element!);
		linkUI.openDialog();
		await Promise.resolve();

		const input = linkUI.formView.element!.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		expect(input.value).toBe('https://example.com/docs');
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe(input.value.length);
		await editor.destroy();
	});
});
