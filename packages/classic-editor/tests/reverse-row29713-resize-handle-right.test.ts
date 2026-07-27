// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse row 29713 / tinymce#9627 resize handle placement', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('keeps the bidirectional editor resize handle at the right end', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			resize: 'both',
			initialData: '<p>Resizable editor</p>',
		});

		const editorElement = editor.ui.view.element!;
		const handle = editorElement.querySelector<HTMLElement>('[data-editor-clone-editor-resize-handle="true"]')!;

		expect(handle.parentElement).toBe(editorElement);
		expect(editorElement.lastElementChild).toBe(handle);
		expect(handle.style.marginLeft).toBe('auto');
		expect(handle.style.alignSelf).toBe('flex-end');
		expect(handle.style.width).toBe('12px');
		expect(handle.style.cursor).toBe('nwse-resize');
	});
});
