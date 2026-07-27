// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('issue corpus row 28191 / tinymce#6125', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;
	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('keeps an inline SVG when source mode is toggled twice', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [
					{ name: 'svg', attributes: true, classes: true, styles: true },
					{ name: 'path', attributes: true, classes: true, styles: true },
				],
			},
			initialData: '<p>Initial</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = editor.ui.view.element!.querySelector<HTMLTextAreaElement>(
			'textarea[data-editor-clone-source-editing="true"]',
		)!;
		textarea.value = '<p><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 10"><path d="M24 10h-10v-10h-4v10h-10v4h10v10h4v-10h10z" /></svg></p>';
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(textarea.value).toContain('<svg');
		expect(textarea.value).toContain('<path');
	});
});
