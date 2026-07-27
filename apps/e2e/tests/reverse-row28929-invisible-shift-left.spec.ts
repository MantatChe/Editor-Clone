// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	flushEditorCommands,
	setData,
	setSelectionInBlock,
	toolbarButton,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

async function selectedText(page: import('@playwright/test').Page): Promise<string> {
	return page.evaluate(() => (window.getSelection()?.toString() ?? '').replace(/\u200b/g, ''));
}

test('reverse row 28929 / tinymce#7659: invisible characters do not reset Shift+ArrowLeft selection after a pause', async ({ page }) => {
	await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1`);
	await setData(page, '<p>abcdef</p>');
	await toolbarButton(page, 'Show invisible characters').click();
	await setSelectionInBlock(page, 0, 'end');
	await page.waitForTimeout(100);

	await page.keyboard.press('Shift+ArrowLeft');
	await page.waitForTimeout(50);
	await page.waitForTimeout(2100);
	await page.keyboard.press('Shift+ArrowLeft');
	await page.waitForTimeout(50);
	await page.keyboard.press('Shift+ArrowLeft');
	await page.waitForTimeout(100);

	await expect.poll(() => selectedText(page)).toBe('def');
	await flushEditorCommands(page);
	await expect.poll(() => selectedText(page)).toBe('def');
});
