// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('issue corpus row 27822 / tinymce#5343', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('keeps a template placeholder in source mode without reordering it', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: { allow: [{ name: 'table', attributes: true, classes: true, styles: true }] },
			initialData: '<p>Initial</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = editor.ui.view.element!.querySelector<HTMLTextAreaElement>(
			'textarea[data-editor-clone-source-editing="true"]',
		)!;
		const source = '<table><tr><td>$REC_CHG_LINES$</td></tr></table><p>After</p>';
		textarea.value = source;
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(textarea.value).toContain('$REC_CHG_LINES$');
		expect(textarea.value.indexOf('$REC_CHG_LINES$')).toBeLessThan(textarea.value.indexOf('<p>After</p>'));
	});
});
