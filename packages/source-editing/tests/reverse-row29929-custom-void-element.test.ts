// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse row 29929 / tinymce#10256 configurable custom void elements', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('keeps configured tmpl_var elements self-closing in source mode and exported data', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			sourceEditing: { customVoidElements: ['tmpl_var'] },
			generalHtmlSupport: {
				allow: [{ name: 'tmpl_var', attributes: ['name'] }],
			},
			initialData: '<p>Hello <tmpl_var name="PERSON"/>!</p>',
		});

		expect(editor.getData()).toBe('<p>Hello <tmpl_var name="PERSON" />!</p>');
		editor.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editor).value).toBe('<p>Hello <tmpl_var name="PERSON" />!</p>');

		getTextarea(editor).value = '<p>Dear <tmpl_var name="PERSON"/>.</p>';
		getTextarea(editor).dispatchEvent(new Event('input', { bubbles: true }));
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe('<p>Dear <tmpl_var name="PERSON" />.</p>');
		editor.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editor).value).toBe('<p>Dear <tmpl_var name="PERSON" />.</p>');
	});

	it('does not make unconfigured non-void elements self-closing', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			sourceEditing: { customVoidElements: ['tmpl_var', 'invalid name', ''] },
			generalHtmlSupport: {
				allow: [
					{ name: 'tmpl_var', attributes: true },
					{ name: 'i', attributes: true, classes: true },
				],
			},
			initialData: '<p><tmpl_var name="PERSON"/><i class="icon"/></p>',
		});

		expect(editor.getData()).toBe(
			'<p><tmpl_var name="PERSON" /><i class="icon"></i></p>',
		);
	});
});

function getTextarea(editor: ClassicEditor): HTMLTextAreaElement {
	const textarea = editor.ui.view.element?.querySelector<HTMLTextAreaElement>(
		'textarea[data-editor-clone-source-editing="true"]',
	);
	expect(textarea).not.toBeNull();
	return textarea!;
}
