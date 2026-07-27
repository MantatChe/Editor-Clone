// SPDX-License-Identifier: MIT

import { test, expect, type Page } from '@playwright/test';
import {
	clickToolbar,
	expectEditorHtmlIsParseable,
	getData,
	selectBlockRange,
	selectTextInBlock,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

test.describe('P4 link and bookmark smoke gate', () => {
	test('bookmark target can be linked from selected text', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Section target</p>');
		await setSelectionInBlock(page, 0, 0);
		await clickToolbar(page, 'Bookmark');
		await page.locator('input[aria-label="Bookmark name"]').fill('intro');
		await clickToolbar(page, 'Apply bookmark');

		await selectTextInBlock(page, 0, 'target');
		await clickToolbar(page, 'Link');
		await linkDialogPanel(page).locator('select[aria-label="Link bookmark"]').selectOption('intro');
		await clickToolbar(page, 'Apply link');

		const data = await getData(page);
		expect(data).toBe('<p><a id="intro" class="ck-bookmark"></a>Section <a href="#intro">target</a></p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('manual link and unlink keep surrounding text stable', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Open docs now</p>');
		await selectBlockRange(page, 0, 5, 9);
		await clickToolbar(page, 'Link');
		await linkDialogPanel(page).locator('input[aria-label="Link URL"]').fill('https://example.test/docs');
		await clickToolbar(page, 'Apply link');
		await expect.poll(() => getData(page)).toContain('<a href="https://example.test/docs"');
		expect(await getData(page)).toContain('>docs</a>');

		await selectBlockRange(page, 0, 5, 9);
		await page.evaluate(() =>
			(window as Window & { editor: { execute: (name: string) => void } }).editor.execute('unlink'),
		);
		expect(await getData(page)).toBe('<p>Open docs now</p>');
		await expectEditorHtmlIsParseable(page);
	});
});

function linkDialogPanel(page: Page) {
	return page.getByRole('toolbar', { name: 'Editor toolbar' }).locator('.ck-link-dialog__panel:not([hidden])');
}
