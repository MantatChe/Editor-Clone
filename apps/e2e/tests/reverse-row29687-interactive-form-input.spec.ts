// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

const FORM_HTML =
	'<form class="editcontent">Input: <input class="editcontent" value="test"></form>' +
	'<br>' +
	'<table class="nonedit"><tbody class="editcontent"><tr><td>' +
	'Item 1 <input value="test" type="text"><input type="checkbox">' +
	'</td></tr></tbody></table>';

test.describe('reverse row 29687 / tinymce#9556 interactive form controls', () => {
	test('text inputs remain keyboard-editable beside a clickable checkbox inside preserved content', async ({
		page,
	}) => {
		await page.goto('/');
		const hostId = await page.evaluate(async input => {
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/classic-editor/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/general-html-support/src/index.ts',
			];
			const [{ ClassicEditor }, { Paragraph }, { GeneralHtmlSupport }] = (await Promise.all(
				urls.map(url => import(/* @vite-ignore */ url)),
			)) as [
				{
					ClassicEditor: {
						create(
							source: HTMLElement,
							config: Record<string, unknown>,
						): Promise<{ destroy(): Promise<void> }>;
					};
				},
				{ Paragraph: unknown },
				{ GeneralHtmlSupport: unknown },
			];
			const wrapper = document.createElement('section');
			wrapper.id = 'row29687-editor';
			const source = document.createElement('div');
			source.innerHTML = input;
			wrapper.appendChild(source);
			document.body.appendChild(wrapper);
			const editor = await ClassicEditor.create(source, {
				plugins: [Paragraph, GeneralHtmlSupport],
				toolbar: { items: [] },
				generalHtmlSupport: {
					allow: [{ name: /^(?:form|input|br|table|tbody|tr|td)$/, attributes: true, classes: true }],
				},
			});
			(window as Window & { row29687Editor?: { destroy(): Promise<void> } }).row29687Editor = editor;
			return wrapper.id;
		}, FORM_HTML);
		const host = page.locator(`#${hostId}`);
		const textInputs = host.locator('input[type="text"], input:not([type])');
		const checkbox = host.locator('input[type="checkbox"]');

		await expect(textInputs).toHaveCount(2);
		await expect(checkbox).toHaveCount(1);
		await textInputs.nth(0).fill('outer updated');
		await textInputs.nth(1).fill('table updated');
		await checkbox.check();

		await expect(textInputs.nth(0)).toHaveValue('outer updated');
		await expect(textInputs.nth(1)).toHaveValue('table updated');
		await expect(checkbox).toBeChecked();

		await page.evaluate(async () => {
			await (window as Window & { row29687Editor?: { destroy(): Promise<void> } }).row29687Editor?.destroy();
		});
	});
});
