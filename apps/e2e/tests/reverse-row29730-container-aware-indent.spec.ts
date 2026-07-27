// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { getData, setData, waitForClassicEditor } from './helpers/classic-editor.js';

test.describe('reverse corpus row 29730 / tinymce#9679', () => {
	test('Increase indent disables at the live editable edge and re-enables on another paragraph', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>First</p><p>Second</p>');
		await page.evaluate(() => {
			const editor = (window as Window & { editor: any }).editor;
			editor.ui.updateToolbar(['indent', 'outdent']);
			editor.ui.view.element.style.width = '220px';
			const first = editor.model.getRoot('main').getChild(0);
			editor.model.change((writer: any) => {
				writer.setSelection(writer.createPositionAt(first, 'end'));
			});
		});

		const indentButton = page.getByRole('toolbar', { name: 'Editor toolbar' }).getByLabel('Increase indent');
		for (let attempt = 0; attempt < 10 && !(await indentButton.isDisabled()); attempt++) {
			await indentButton.click();
		}

		await expect(indentButton).toBeDisabled();
		const geometry = await page.evaluate(() => {
			const editor = (window as Window & { editor: any }).editor;
			const editable = editor.ui.view.editableView.element as HTMLElement;
			const first = editor.model.getRoot('main').getChild(0);
			return {
				width: editable.clientWidth,
				level: first.getAttribute('indent'),
			};
		});
		expect(geometry.level * 40).toBeLessThanOrEqual(geometry.width - 80);
		expect(await getData(page)).toContain(`margin-left:${geometry.level * 40}px`);

		await page.evaluate(() => {
			const editor = (window as Window & { editor: any }).editor;
			const second = editor.model.getRoot('main').getChild(1);
			editor.model.change((writer: any) => {
				writer.setSelection(writer.createPositionAt(second, 'end'));
			});
		});
		await expect(indentButton).toBeEnabled();
	});
});
