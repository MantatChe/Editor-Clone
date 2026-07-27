// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Bold, Italic } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import ClassicEditor from '../src/classiceditor.js';

describe('row 29824 / tinymce#9908: toolbar group tooltip', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
	});

	it('shows the configured tooltip and opens an operable toolbar group', async () => {
		const source = document.createElement('div');
		document.body.append(source);

		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Bold, Italic],
			toolbar: {
				items: ['formatting'],
				groups: {
					formatting: {
						icon: 'bold',
						tooltip: 'Formatting',
						items: ['bold', 'italic'],
					},
				},
			},
			initialData: '<p>Grouped</p>',
		});

		const trigger = editor.ui.view.toolbar!.element!.querySelector<HTMLButtonElement>(
			'[data-editor-clone-toolbar-group="formatting"]',
		);
		expect(trigger).not.toBeNull();
		expect(trigger!.getAttribute('aria-label')).toBe('Formatting');
		expect(trigger!.getAttribute('data-editor-clone-tooltip')).toBe('Formatting');

		trigger!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
		const tooltip = [...document.querySelectorAll<HTMLElement>('[role="tooltip"]')].find(
			element => element.textContent === 'Formatting',
		);
		expect(tooltip?.hidden).toBe(false);
		expect(trigger!.getAttribute('aria-describedby')).toBe(tooltip?.id);

		trigger!.click();
		const panel = document.querySelector<HTMLElement>(
			'[data-editor-clone-toolbar-group-panel="formatting"]',
		);
		expect(trigger!.getAttribute('aria-expanded')).toBe('true');
		expect(panel?.hidden).toBe(false);
		expect(
			[...(panel?.querySelectorAll<HTMLButtonElement>('button') ?? [])].map(button =>
				button.getAttribute('aria-label'),
			),
		).toEqual(['Bold - Ctrl+B', 'Italic - Ctrl+I']);
		const groupButtons = [...panel!.querySelectorAll<HTMLButtonElement>('button')];
		expect(document.activeElement).toBe(groupButtons[0]);
		panel!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
		expect(document.activeElement).toBe(groupButtons[1]);
		panel!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(panel!.hidden).toBe(true);
		expect(document.activeElement).toBe(trigger);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		trigger!.click();
		panel!.querySelector<HTMLButtonElement>('button')!.click();
		expect(editor.getData()).toBe('<p><strong>Grouped</strong></p>');
		expect(trigger!.getAttribute('aria-expanded')).toBe('false');
	});
});
