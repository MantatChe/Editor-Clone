// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

test.describe('reverse row 29677 / tinymce#9534 empty style formats context menu', () => {
	test('style_formats_autohide suppresses an empty image-only Formats menu on a paragraph', async ({ page }) => {
		await page.goto('/');
		await page.evaluate(async () => {
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/classic-editor/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/style/src/index.ts',
			];
			const [{ ClassicEditor }, { Paragraph }, { Style }] = (await Promise.all(
				urls.map(url => import(/* @vite-ignore */ url)),
			)) as [
				{
					ClassicEditor: {
						create(
							source: HTMLElement,
							config: Record<string, unknown>,
						): Promise<{ destroy(): Promise<void> }>;
					};
				},
				{ Paragraph: unknown },
				{ Style: unknown },
			];
			const source = document.createElement('div');
			source.innerHTML = '<p>Right click me</p>';
			document.body.append(source);
			const editor = await ClassicEditor.create(source, {
				plugins: [Paragraph, Style],
				toolbar: { items: [] },
				contextmenu: 'style',
				style_formats_autohide: true,
				style_formats: [
					{
						title: 'Image border',
						selector: 'img',
						classes: 'image-border',
					},
				],
			});
			(window as Window & { row29677Editor?: typeof editor }).row29677Editor = editor;
		});

		await page.locator('.ck-editor__editable p').click({ button: 'right' });
		const menu = page.locator('.ck-context-menu');
		await expect(menu).toBeHidden();
		await expect(menu.locator('[role="menuitem"]:visible')).toHaveCount(0);

		await page.evaluate(async () => {
			await (
				window as Window & {
					row29677Editor?: { destroy(): Promise<void> };
				}
			).row29677Editor?.destroy();
		});
	});
});
