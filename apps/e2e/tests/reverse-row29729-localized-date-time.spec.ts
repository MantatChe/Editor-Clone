// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { CLASSIC_DEMO, getData, setData, waitForClassicEditor } from './helpers/classic-editor.js';

interface DateTimeProbeEditor {
	readonly locale: { readonly contentLanguage: string };
	readonly ui: { updateToolbar(items: readonly string[]): void };
	execute(commandName: string, options?: Record<string, unknown>): unknown;
}

test.describe('reverse corpus row 29729 / tinymce#9678', () => {
	test('insertDateTime follows the editor content language for weekday and month names', async ({ page }) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?contentLanguage=nl-NL`);
		await setData(page, '<p></p>');
		await page.evaluate(() => {
			const editor = (window as Window & { editor: DateTimeProbeEditor }).editor;
			editor.ui.updateToolbar(['insertDateTime']);
		});

		const button = page
			.getByRole('toolbar', { name: 'Editor toolbar' })
			.getByRole('button', { name: 'Insert date and time', exact: true });
		await expect(button).toBeVisible();
		await expect(button).toBeEnabled();

		const result = await page.evaluate(() => {
			const editor = (window as Window & { editor: DateTimeProbeEditor }).editor;
			return {
				contentLanguage: editor.locale.contentLanguage,
				inserted: editor.execute('insertDateTime', {
					value: '2024-06-06T14:05:09.000Z',
					format: '%A %d %B %Y',
					timeZone: 'UTC',
				}),
			};
		});

		expect(result).toEqual({
			contentLanguage: 'nl-NL',
			inserted: 'donderdag 06 juni 2024',
		});
		expect(await getData(page)).toBe('<p>donderdag 06 juni 2024</p>');
	});
});
