// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Paragraph, Undo, UndoTestEditor } from './_helpers.js';

const PROTECTED_VALUE = '<!--PROTECTED: customer_account_id -->';
const INITIAL_DATA = `<p>Before</p>${PROTECTED_VALUE}<p>After</p>`;

describe('reverse row 29927 / tinymce#10248 protected content undo', () => {
	it('keeps a configured protected value byte-for-byte through edit, undo, and redo', async () => {
		const editor = await UndoTestEditor.create(
			{
				generalHtmlSupport: {
					protect: [/<!--PROTECTED:[\s\S]*?-->/g],
				},
				initialData: INITIAL_DATA,
			},
			[Paragraph, GeneralHtmlSupport, Undo],
		);

		expect(editor.getData()).toBe(INITIAL_DATA);

		const firstParagraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText(' changed', firstParagraph, 'end');
		});
		expect(editor.getData()).toBe(`<p>Before changed</p>${PROTECTED_VALUE}<p>After</p>`);

		editor.execute('undo');
		expect(editor.getData()).toBe(INITIAL_DATA);
		expect(editor.getData()).not.toContain('>--&gt;');

		editor.execute('redo');
		expect(editor.getData()).toBe(`<p>Before changed</p>${PROTECTED_VALUE}<p>After</p>`);

		await editor.destroy();
	});
});
