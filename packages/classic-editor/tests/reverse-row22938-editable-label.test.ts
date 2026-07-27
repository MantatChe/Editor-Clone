// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse row 22938 / slab/quill#4158 programmatic editable labels', () => {
	let wrapper: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		wrapper?.remove();
	});

	it('associates a source textarea label with the replacement editable', async () => {
		wrapper = document.createElement('div');
		wrapper.innerHTML = '<label for="access-request-message">Custom Message</label><textarea id="access-request-message"><p>Initial</p></textarea>';
		document.body.appendChild(wrapper);
		const textarea = wrapper.querySelector<HTMLTextAreaElement>('textarea')!;
		const label = wrapper.querySelector<HTMLLabelElement>('label')!;

		editor = await ClassicEditor.create(textarea, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		const editable = editor.ui.view.editableView.element!;
		const labelledBy = editable.getAttribute('aria-labelledby');
		expect(labelledBy).toBeTruthy();
		expect(label.id).toBeTruthy();
		expect(labelledBy!.split(/\s+/)).toContain(label.id);
		expect(editable.getAttribute('aria-label')).toBeNull();
	});
});
