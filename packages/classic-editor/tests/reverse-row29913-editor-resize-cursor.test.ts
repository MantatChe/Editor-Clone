// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse exact row 29913 / tinymce#10189', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('uses a vertical resize cursor when resize is configured as true', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			resize: true,
			initialData: '<p>Resizable editor</p>',
		});

		const handle = editor.ui.view.element!.querySelector<HTMLElement>(
			'[data-editor-clone-editor-resize-handle="true"]',
		);

		expect(handle).not.toBeNull();
		expect(handle!.style.cursor).toBe('ns-resize');
		expect(handle!.getAttribute('aria-orientation')).toBe('vertical');

		handle!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
		expect(editor.ui.view.editableView.element!.style.height).toBe('130px');
		expect(handle!.getAttribute('aria-valuenow')).toBe('130');
	});

	it('uses a diagonal cursor only for explicitly bidirectional resizing', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			resize: 'both',
			initialData: '<p>Resizable editor</p>',
		});

		const handle = editor.ui.view.element!.querySelector<HTMLElement>(
			'[data-editor-clone-editor-resize-handle="true"]',
		)!;
		expect(handle.style.cursor).toBe('nwse-resize');
	});
});
