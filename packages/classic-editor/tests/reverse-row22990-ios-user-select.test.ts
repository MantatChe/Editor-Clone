// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse row 22990 / slab/quill#4235 inherited user-select on iOS Safari', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
	});

	it('forces the editable back to selectable text when the page disables selection globally', async () => {
		container = document.createElement('div');
		container.style.userSelect = 'none';
		container.innerHTML = '<p>Hello World!</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		const editable = editor.ui.view.editableView.element!;
		expect(editable.style.userSelect).toBe('text');
		expect(editable.style.getPropertyValue('-webkit-user-select')).toBe('text');
	});
});
