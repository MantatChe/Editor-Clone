// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Bold, Italic } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import ClassicEditor from '../src/classiceditor.js';

describe('row 29862 / tinymce#10036: optional toolbar group name', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
	});

	it('creates an operable toolbar group when the group has items but no name', async () => {
		const source = document.createElement('div');
		document.body.append(source);

		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Bold, Italic],
			toolbar: {
				items: [
					{
						items: ['bold', '|', 'italic'],
					},
				],
			},
			initialData: '<p>Grouped controls</p>',
		});

		const group = editor.ui.view.toolbar!.element!.querySelector<HTMLElement>(
			'.ck-toolbar__group',
		);
		const buttons = [...(group?.querySelectorAll<HTMLButtonElement>('button') ?? [])];

		expect(group?.getAttribute('role')).toBe('group');
		expect(group?.hasAttribute('aria-label')).toBe(false);
		expect(group?.querySelectorAll('[role="separator"]')).toHaveLength(1);
		expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual([
			'Bold - Ctrl+B',
			'Italic - Ctrl+I',
		]);

		buttons[0]?.focus();
		editor.ui.view.toolbar!.element!.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: 'ArrowRight',
				bubbles: true,
				cancelable: true,
			}),
		);
		expect(document.activeElement).toBe(buttons[1]);
	});
});
