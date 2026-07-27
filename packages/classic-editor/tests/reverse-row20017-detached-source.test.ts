// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse row 20017 / reference-editor#20017', () => {
	it('does not crash when ClassicEditor.create receives a detached source element', async () => {
		const source = document.createElement('div');
		source.innerHTML = '<p>detached</p>';
		const editor = await ClassicEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		expect(editor.getData()).toBe('<p>detached</p>');
		expect(editor.ui.view.editableView.element).toBeTruthy();
		await editor.destroy();
	});
});
