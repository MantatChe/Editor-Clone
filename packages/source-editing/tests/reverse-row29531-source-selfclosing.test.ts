// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/dist/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse row 29531 / tinymce#9183 source editor self-closing non-void tags', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	function getTextarea(): HTMLTextAreaElement {
		return editor!.ui.view.element!.querySelector('textarea[data-editor-clone-source-editing="true"]')!;
	}

	it('keeps following source text outside a self-closing i element', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			generalHtmlSupport: { allow: [{ name: 'i', classes: true }] },
			initialData: '<p>initial</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		getTextarea().value = '<p>before <i class="fa fa-cog" /> after</p>';
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(getTextarea().value).toBe('<p>before <i class="fa fa-cog"></i> after</p>');
	});
});
