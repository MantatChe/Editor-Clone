// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse exact row 29902 / tinymce#10153', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('treats an auto-resize bottom margin of zero as an explicit value', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			autoResize: {
				enabled: true,
				bottomMargin: 0,
				minHeight: 120,
			},
			initialData: '<p>Auto-sized editor</p>',
		});
		const editable = editor.ui.view.editableView.element!;
		Object.defineProperty(editable, 'scrollHeight', { configurable: true, value: 200 });

		editor.ui.refreshAutoResize();

		expect(editable.style.height).toBe('200px');
	});

	it('keeps a usable minimum height with the zero-margin migration alias', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			autoresize_bottom_margin: 0,
			initialData: '<p>Type here</p>',
		});
		const editable = editor.ui.view.editableView.element!;
		Object.defineProperty(editable, 'scrollHeight', { configurable: true, value: 0 });

		editor.ui.refreshAutoResize();

		expect(editable.style.height).toBe('120px');
		expect(editable.style.overflowY).toBe('hidden');
	});
});
