// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { editable, pastePlainText, setData, setSelectionInBlock, waitForClassicEditor } from './helpers/classic-editor.js';

test.describe('reverse corpus row 29747 / tinymce#9723', () => {
	test('plain-text paste does not scroll the outer page away from the editor', async ({ page }) => {
		await waitForClassicEditor(page);
		await page.evaluate(() => {
			document.body.style.minHeight = '5000px';
			document.documentElement.style.minHeight = '5000px';
			const editableElement = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]');
			if (editableElement) editableElement.style.minHeight = '120px';
			window.scrollTo(0, 0);
		});
		await setData(page, '<p>paste target</p>');
		await editable(page).click();
		await setSelectionInBlock(page, 0, 'end');
		await page.evaluate(() => window.scrollTo(0, 0));
		const before = await page.evaluate(() => window.scrollY);

		const longText = Array.from({ length: 220 }, (_, index) => `row-${index + 1} lorem ipsum`).join('\n');
		await pastePlainText(page, longText);
		await page.waitForTimeout(100);

		const after = await page.evaluate(() => window.scrollY);
		expect(after).toBeLessThanOrEqual(before + 20);
	});
});
