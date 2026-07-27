// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { TextPartLanguage } from '@editor-clone/text-part-language';
import ClassicEditor from '../src/classiceditor.js';

describe('row 29738 / tinymce#9697: direction actions in a toolbar-free menu bar', () => {
	let host: HTMLDivElement | undefined;

	afterEach(() => {
		host?.remove();
		host = undefined;
	});

	it('exposes LTR and RTL menu items when block direction is active', async () => {
		host = document.createElement('div');
		document.body.appendChild(host);
		const editor = await ClassicEditor.create(host, {
			plugins: [Paragraph, TextPartLanguage],
			toolbar: { items: [] },
			menuBar: true,
			initialData: '<p>text</p>',
		});
		const menuBar = editor.ui.view.element?.querySelector<HTMLElement>('[role="menubar"]');

		expect(menuBar).toBeTruthy();
		const labels = [...menuBar!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].map(
			item => item.textContent,
		);
		expect(labels).toContain('Left to right');
		expect(labels).toContain('Right to left');

		const rtlItem = [...menuBar!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find(
			item => item.textContent === 'Right to left',
		);
		expect(rtlItem).toBeTruthy();
		rtlItem!.click();
		expect(editor.getData()).toBe('<p dir="rtl">text</p>');
		await editor.destroy();
	});
});
