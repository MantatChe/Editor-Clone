// SPDX-License-Identifier: MIT

import { expect, test, type Page } from '@playwright/test';

type HeadlessWindow = Window & {
	headlessEditor?: {
		getData(): string;
		setData(data: string): void;
		execute(name: string): void;
		detachEditable(): void;
		getCommandState(name: string): { value: unknown; isEnabled: boolean } | null;
	};
	headlessEvents?: string[];
};

const HEADLESS_DEMO = '/slices/P21-headless/index.html';

async function waitForHeadlessEditor(page: Page): Promise<void> {
	await page.goto(HEADLESS_DEMO);
	await expect(page.locator('#headless-status')).toHaveText('ready');
}

test.describe('P21-S01 headless editor browser smoke', () => {
	test('mounts into host editable without toolbar chrome', async ({ page }) => {
		await waitForHeadlessEditor(page);

		const editable = page.locator('#headless-editable');
		await expect(editable).toHaveAttribute('contenteditable', 'true');
		await expect(editable).toHaveAttribute('role', 'textbox');
		await expect(editable).toHaveAttribute('aria-multiline', 'true');
		await expect(editable).toHaveAttribute('data-editor-clone-headless-mounted', 'true');
		await expect(editable).toContainText('Headless boot');
		await expect(page.locator('[role="toolbar"], .ck-toolbar')).toHaveCount(0);
	});

	test('exposes browser-side data, command, and subscription surfaces', async ({ page }) => {
		await waitForHeadlessEditor(page);

		await page.locator('#set-data').click();
		await expect(page.locator('#headless-data')).toContainText('<p>Browser host data</p>');

		await page.locator('#toggle-bold').click();
		await expect
			.poll(() =>
				page.evaluate(() => {
					const win = window as HeadlessWindow;
					return win.headlessEditor?.getCommandState('bold')?.value ?? null;
				}),
			)
			.toBe(true);

		const events = await page.evaluate(() => (window as HeadlessWindow).headlessEvents ?? []);
		expect(events.some(event => event.includes('content:<p>Browser host data</p>'))).toBe(true);
		expect(events.some(event => event.startsWith('bold:true'))).toBe(true);
	});

	test('detaches without mutating the old host on later data loads', async ({ page }) => {
		await waitForHeadlessEditor(page);
		const beforeDetach = await page.locator('#headless-editable').innerHTML();

		await page.evaluate(() => {
			const win = window as HeadlessWindow;
			win.headlessEditor?.detachEditable();
			win.headlessEditor?.setData('<p>Detached data</p>');
		});

		await expect(page.locator('#headless-editable')).not.toHaveAttribute('data-editor-clone-headless-mounted', 'true');
		expect(await page.locator('#headless-editable').innerHTML()).toBe(beforeDetach);
	});
});
