// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	selectBlockRange,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

const P20_DEMO = `${CLASSIC_DEMO}?probes=1`;

function floatingToolbar(page: import('@playwright/test').Page) {
	return page.locator('[data-editor-clone-floating-toolbar="true"]');
}

test.describe('P20 phase smoke — contextual UI and accessibility', () => {
	test('P20/S01/floating-toolbar-selection-bold - bubble appears for selected inline text and formats it', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P20_DEMO);
		await setData(page, '<p>abcdef</p>');
		await selectBlockRange(page, 0, 1, 5);
		await expect(floatingToolbar(page)).toBeVisible();
		await floatingToolbar(page).locator('button[aria-label="Bold"]').click();
		await flushEditorCommands(page);
		await expect.poll(() => getData(page)).toBe('<p>a<strong>bcde</strong>f</p>');
	});

	test('P20/S01/floating-toolbar-keyboard - Alt+F10 moves focus into bubble and Escape returns it', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P20_DEMO);
		await setData(page, '<p>keyboard access</p>');
		await selectBlockRange(page, 0, 0, 8);
		await page.keyboard.press('Alt+F10');
		await expect(floatingToolbar(page).locator('button[aria-label="Bold"]')).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(floatingToolbar(page)).toBeHidden();
		await expect(editable(page)).toBeFocused();
	});

	test('P20/S01/floating-toolbar-ime-guard - bubble stays hidden while composing', async ({ page }) => {
		await waitForClassicEditor(page, P20_DEMO);
		await setData(page, '<p>composition guard</p>');
		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { editing: { view: { _setComposing?: (value: boolean) => void } } } }
			).editor;
			editor.editing.view._setComposing?.(true);
		});
		await selectBlockRange(page, 0, 0, 11);
		await expect(floatingToolbar(page)).toBeHidden();
	});

	test('P20/S01/floating-toolbar-hides-on-collapsed-selection - bubble closes when selection collapses', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P20_DEMO);
		await setData(page, '<p>floating toolbar smoke</p>');
		await selectBlockRange(page, 0, 0, 8);
		await expect(floatingToolbar(page)).toBeVisible();
		await editable(page).click();
		await flushEditorCommands(page);
		await expect(floatingToolbar(page)).toBeHidden();
	});

	test('P20/S01/floating-toolbar-labels - inline controls remain discoverable and data stays parseable', async ({
		page,
	}) => {
		await waitForClassicEditor(page, P20_DEMO);
		await setData(page, '<p>accessible labels</p>');
		await selectBlockRange(page, 0, 0, 10);
		for (const label of ['Bold', 'Italic', 'Link']) {
			await expect(floatingToolbar(page).locator(`button[aria-label="${label}"]`)).toHaveCount(1);
		}
		await expectEditorHtmlIsParseable(page);
	});
});
