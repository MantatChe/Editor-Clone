// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

type VueExampleWindow = Window & {
	vueHeadlessEditor?: {
		getCommandState(name: string): { value: unknown; isEnabled: boolean } | null;
	};
	vueHeadlessDestroyed?: boolean;
};

test.describe('P21-S03 Vue basic example', () => {
	test('mounts the Vue adapter without toolbar chrome', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('#vue-status')).toHaveText('ready');
		await expect(page.locator('#vue-headless-editable')).toHaveAttribute('contenteditable', 'true');
		await expect(page.locator('#vue-headless-editable')).toHaveAttribute('aria-label', 'Vue article body');
		await expect(page.locator('#vue-headless-editable')).toContainText('Vue adapter boot');
		await expect(page.locator('[role="toolbar"], .ck-toolbar')).toHaveCount(0);
	});

	test('updates composables for data, selection, and command state', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('#vue-status')).toHaveText('ready');

		await page.locator('#vue-set-data').click();
		await expect(page.locator('#vue-data')).toContainText('<p>Vue host data</p>');
		await expect(page.locator('#vue-selection')).not.toHaveText('none');

		await page.locator('#vue-toggle-bold').click();
		await expect(page.locator('#vue-bold')).toHaveText('true');
		await expect
			.poll(() =>
				page.evaluate(() => {
					const win = window as VueExampleWindow;
					return win.vueHeadlessEditor?.getCommandState('bold')?.value ?? null;
				}),
			)
			.toBe(true);
	});

	test('destroys the editor when Vue unmounts the component', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('#vue-status')).toHaveText('ready');
		await page.locator('#vue-unmount').click();
		await expect(page.locator('#vue-status')).toHaveText('destroyed');
		await expect(page.locator('#vue-headless-editable')).toHaveCount(0);
		await expect
			.poll(() => page.evaluate(() => Boolean((window as VueExampleWindow).vueHeadlessDestroyed)))
			.toBe(true);
	});
});
