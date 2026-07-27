// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse exact row 29922 / tinymce#10230', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('preserves a narrowly protected image template source without disabling global sanitization', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				protect: [/<img\s+src="data:image\/jpeg;base64,\{\{SOME_SRC\}\}"\s*\/>/g],
			},
			initialData: '<p>Initial</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = editor.ui.view.element!.querySelector<HTMLTextAreaElement>(
			'textarea[data-editor-clone-source-editing="true"]',
		)!;
		const trustedTemplate = '<img src="data:image/jpeg;base64,{{SOME_SRC}}" />';
		textarea.value = `${trustedTemplate}<script>alert(1)</script><p onclick="alert(2)">After</p>`;

		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(textarea.value).toContain(trustedTemplate);
		expect(textarea.value).toContain('<p>After</p>');
		expect(textarea.value).not.toContain('<script');
		expect(textarea.value).not.toContain('onclick');
	});
});
