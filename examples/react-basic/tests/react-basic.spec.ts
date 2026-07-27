// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

type ReactExampleWindow = Window & {
	reactHeadlessEditor?: {
		getCommandState(name: string): { value: unknown; isEnabled: boolean } | null;
	};
	reactHeadlessDestroyed?: boolean;
};

test.describe('P21-S02 React basic example', () => {
	test('mounts the React adapter without toolbar chrome', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('#react-status')).toHaveText('ready');
		await expect(page.locator('#react-headless-editable')).toHaveAttribute('contenteditable', 'true');
		await expect(page.locator('#react-headless-editable')).toHaveAttribute('aria-label', 'React article body');
		await expect(page.locator('#react-headless-editable')).toContainText('React adapter boot');
		await expect(page.locator('[role="toolbar"], .ck-toolbar')).toHaveCount(0);
	});

	test('updates hooks for data, selection, and command state', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('#react-status')).toHaveText('ready');

		await page.locator('#react-set-data').click();
		await expect(page.locator('#react-data')).toContainText('<p>React host data</p>');
		await expect(page.locator('#react-selection')).not.toHaveText('none');

		await page.locator('#react-toggle-bold').click();
		await expect(page.locator('#react-bold')).toHaveText('true');
		await expect
			.poll(() =>
				page.evaluate(() => {
					const win = window as ReactExampleWindow;
					return win.reactHeadlessEditor?.getCommandState('bold')?.value ?? null;
				}),
			)
			.toBe(true);
	});

	test('destroys the editor when React unmounts the component', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('#react-status')).toHaveText('ready');
		await page.locator('#react-unmount').click();
		await expect(page.locator('#react-status')).toHaveText('destroyed');
		await expect(page.locator('#react-headless-editable')).toHaveCount(0);
		await expect
			.poll(() => page.evaluate(() => Boolean((window as ReactExampleWindow).reactHeadlessDestroyed)))
			.toBe(true);
	});
});
