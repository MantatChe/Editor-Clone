// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse row 29761 / tinymce#9750 external scripts in source editing', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('does not load or execute script tags even when a broad HTML rule asks to allow them', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
			initialData: '<p>Initial</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = editor.ui.view.element!.querySelector<HTMLTextAreaElement>(
			'textarea[data-editor-clone-source-editing="true"]',
		)!;
		textarea.value =
			'<script src="https://example.invalid/editor-payload.js"></script>' +
			'<script>globalThis.__editorCloneExternalScriptExecuted = true</script>' +
			'<p onclick="globalThis.__editorCloneExternalScriptExecuted = true">Safe content</p>';

		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe('<p>Safe content</p>');
		expect(editor.ui.view.editableView.element?.querySelector('script')).toBeNull();
		expect(
			(globalThis as typeof globalThis & { __editorCloneExternalScriptExecuted?: boolean })
				.__editorCloneExternalScriptExecuted,
		).toBeUndefined();

		editor.execute(SOURCE_EDITING_COMMAND);
		expect(textarea.value).toBe('<p>Safe content</p>');
	});
});
