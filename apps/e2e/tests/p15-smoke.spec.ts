// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	expectEditorHtmlIsParseable,
	getData,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { executeEditor, readCommandPresence } from './helpers/editor-command.js';

async function executeWithBrowserFile<T>(
	page: import('@playwright/test').Page,
	command: string,
	file: { readonly name: string; readonly type: string; readonly contents: string },
	options: Record<string, unknown> = {},
): Promise<T> {
	return page.evaluate(
		({ name, fileInit, commandOptions }) => {
			const editor = (window as Window & { editor: { execute: (command: string, value?: unknown) => unknown } })
				.editor;
			const file = new File([fileInit.contents], fileInit.name, { type: fileInit.type });
			return editor.execute(name, { ...commandOptions, file });
		},
		{ name: command, fileInit: file, commandOptions: options },
	) as Promise<T>;
}

test.describe('P15 phase smoke — uploads and asset manager', () => {
	test('P15/S01/base64-upload-file - browser File upload inserts a data URL image', async ({ page }) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1&p15Base64Upload=1`);
		const result = await executeWithBrowserFile<{ src: string; alt: string }>(page, 'uploadImage', {
			name: 'hero-shot.png',
			type: 'image/png',
			contents: 'browser-png',
		});
		expect(result.src).toMatch(/^data:image\/png;base64,/u);
		await expect.poll(() => getData(page)).toContain('alt="hero shot"');
		await expectEditorHtmlIsParseable(page);
	});

	test('P15/S02/simple-upload-route - multipart upload response becomes image data', async ({ page }) => {
		await page.route('**/_editor-clone-e2e/simple-upload', async route => {
			await route.fulfill({
				status: 201,
				contentType: 'application/json',
				body: JSON.stringify({ default: '/u.png' }),
			});
		});
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1&p15SimpleUpload=1`);
		await setData(page, '<p></p>');
		await executeWithBrowserFile(page, 'uploadImage', { name: 'simple.png', type: 'image/png', contents: 'x' });
		await expect.poll(() => getData(page)).toContain('src="/u.png"');
		await expectEditorHtmlIsParseable(page);
	});

	test('P15/S03/asset-manager-panel - asset manager searches, inserts, and exposes upload control', async ({
		page,
	}) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1&p15Panels=1`);
		const panel = page.locator('#editor-clone-asset-manager-panel .ck-asset-manager');
		await expect(panel.locator('input[aria-label="Search assets"]')).toBeVisible();
		await panel.locator('input[aria-label="Search assets"]').fill('Logo');
		await panel.locator('button[data-asset-id="logo"]').click();
		await expect.poll(() => getData(page)).toContain('src="https://example.test/assets/logo.png"');
		await expect(panel.locator('input[aria-label="Upload asset"]')).toBeVisible();
	});

	test('P15/S04/provider-picker - provider picker inserts a responsive image', async ({ page }) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1&p15Uploadcare=1`);
		await executeEditor(page, 'openUploadcareLikePicker', { alt: 'Picked alt' });
		await expect.poll(() => getData(page)).toContain('https://cdn.example.test/files/picked-browser/');
		await expect.poll(() => getData(page)).toContain('alt="Picked alt"');
	});

	test('P15/S01-S04/upload-command-presence - upload feature commands stay registered together', async ({ page }) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1&p15Panels=1&p15Uploadcare=1`);
		expect(await readCommandPresence(page, ['uploadImage', 'openUploadcareLikePicker'])).toEqual({
			uploadImage: true,
			openUploadcareLikePicker: true,
		});
	});
});
