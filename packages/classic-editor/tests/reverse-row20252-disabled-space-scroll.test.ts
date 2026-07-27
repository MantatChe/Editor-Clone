// SPDX-License-Identifier: MIT

import { describe, expect, it, afterEach } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse row 20252 / slab/quill#908', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('prevents page-space scrolling after the focused editor becomes read-only', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Long document</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		const editable = editor.ui.view.editableView.element!;
		editable.focus();
		editor.isReadOnly = true;

		const event = new KeyboardEvent('keydown', {
			key: ' ',
			code: 'Space',
			bubbles: true,
			cancelable: true,
		});
		document.body.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
	});
});
