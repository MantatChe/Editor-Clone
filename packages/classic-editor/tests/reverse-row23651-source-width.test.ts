// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse row 23651 / tinymce#878 textarea width', () => {
	let editor: ClassicEditor | null = null;
	let textarea: HTMLTextAreaElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		textarea?.remove();
		textarea = null;
		document.body.replaceChildren();
	});

	it('preserves an explicit source textarea width on the classic editor shell', async () => {
		textarea = document.createElement('textarea');
		textarea.style.width = '600px';
		textarea.value = '<p>Fixed width</p>';
		document.body.appendChild(textarea);

		editor = await ClassicEditor.create(textarea, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		expect(editor.ui.view.element?.style.width).toBe('600px');
		expect(editor.getData()).toBe('<p>Fixed width</p>');
	});
});
