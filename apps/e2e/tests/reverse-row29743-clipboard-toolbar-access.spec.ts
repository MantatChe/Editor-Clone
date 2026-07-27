// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { getData, setData, waitForClassicEditor } from './helpers/classic-editor.js';

test.describe('reverse corpus row 29743 / tinymce#9709', () => {
	test('Paste toolbar button reads the browser Clipboard API after permission is granted', async ({
		context,
		page,
	}) => {
		await waitForClassicEditor(page);
		await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
			origin: new URL(page.url()).origin,
		});
		await setData(page, '<p></p>');
		await page.evaluate(async () => {
			const editor = (
				window as Window & {
					editor: {
						ui: { updateToolbar(items: readonly string[]): void };
					};
				}
			).editor;
			editor.ui.updateToolbar(['paste']);
			await navigator.clipboard.writeText('browser clipboard paste');
		});

		await page.getByRole('toolbar', { name: 'Editor toolbar' }).getByLabel('Paste', { exact: true }).click();

		await expect.poll(() => getData(page)).toBe('<p>browser clipboard paste</p>');
	});
});
