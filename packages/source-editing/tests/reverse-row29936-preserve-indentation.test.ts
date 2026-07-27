// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

const INDENTED_MOODLE_BUTTONS = [
	'<div class="actions">',
	'\t<button class="btn btn-primary" type="button">Save</button>',
	'\t<button class="btn btn-secondary" type="button">Cancel</button>',
	'</div>',
].join('\n');

describe('reverse row 29936 / tinymce#10307 source indentation preservation', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('preserves indented button markup across source toggles and exported data', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			sourceEditing: { preserveWhitespace: true },
			generalHtmlSupport: {
				allow: [
					{ name: 'div', attributes: true, classes: true, styles: true },
					{ name: 'button', attributes: true, classes: true, styles: true },
				],
			},
			initialData: INDENTED_MOODLE_BUTTONS,
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editor).value).toBe(INDENTED_MOODLE_BUTTONS);

		editor.execute(SOURCE_EDITING_COMMAND);
		expect(editor.getData()).toBe(INDENTED_MOODLE_BUTTONS);

		editor.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editor).value).toBe(INDENTED_MOODLE_BUTTONS);
	});

	it('keeps the preserved source safe and invalidates it after a visual data change', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			sourceEditing: { preserveWhitespace: true },
			generalHtmlSupport: {
				allow: [{ name: /^(div|button)$/u, attributes: true, classes: true, styles: true }],
			},
			initialData:
				'<div>\n\t<button type="button" onclick="alert(1)">Safe label</button>\n</div><script>alert(2)</script>',
		});

		expect(editor.getData()).toBe('<div>\n\t<button type="button">Safe label</button>\n</div>');

		editor.setData('<p>Visual replacement</p>');
		expect(editor.getData()).toBe('<p>Visual replacement</p>');
		editor.execute(SOURCE_EDITING_COMMAND);
		expect(getTextarea(editor).value).toBe('<p>Visual replacement</p>');
	});
});

function getTextarea(editor: ClassicEditor): HTMLTextAreaElement {
	const textarea = editor.ui.view.element?.querySelector<HTMLTextAreaElement>(
		'textarea[data-editor-clone-source-editing="true"]',
	);
	expect(textarea).not.toBeNull();
	return textarea!;
}
