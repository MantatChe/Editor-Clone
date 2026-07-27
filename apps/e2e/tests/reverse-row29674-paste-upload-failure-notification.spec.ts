// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

test.describe('reverse row 29674 / tinymce#9519 pasted image upload failure', () => {
	test('a rejected pasted image is removed and its adapter error is shown', async ({ page }) => {
		await page.goto('/');
		const prevented = await page.evaluate(async () => {
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/classic-editor/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/image/src/index.ts',
			];
			const [{ ClassicEditor }, { Paragraph }, { Image }] = (await Promise.all(
				urls.map(url => import(/* @vite-ignore */ url)),
			)) as [
				{
					ClassicEditor: {
						create(
							source: HTMLElement,
							config: Record<string, unknown>,
						): Promise<{ getData(): string; destroy(): Promise<void> }>;
					};
				},
				{ Paragraph: unknown },
				{ Image: unknown },
			];
			const source = document.createElement('div');
			source.innerHTML = '<p></p>';
			document.body.append(source);
			const editor = await ClassicEditor.create(source, {
				plugins: [Paragraph, Image],
				toolbar: { items: [] },
				image: {
					upload: {
						adapter: () => ({
							async upload() {
								throw new Error('image size is too big!');
							},
						}),
					},
				},
			});
			const transfer = new DataTransfer();
			transfer.items.add(new File([new Uint8Array(2_000_001)], 'oversized.png', { type: 'image/png' }));
			const paste = new ClipboardEvent('paste', {
				bubbles: true,
				cancelable: true,
				clipboardData: transfer,
			});
			const editable = document.querySelector<HTMLElement>('.ck-editor__editable')!;
			editable.dispatchEvent(paste);
			(window as Window & { row29674Editor?: typeof editor }).row29674Editor = editor;
			return paste.defaultPrevented;
		});

		expect(prevented).toBe(true);
		const alert = page.locator('[data-editor-clone-image-upload-notification="error"]');
		await expect(alert).toBeVisible();
		await expect(alert).toContainText('image size is too big!');
		expect(
			await page.evaluate(() =>
				(window as Window & { row29674Editor?: { getData(): string } }).row29674Editor?.getData(),
			),
		).toBe('<p></p>');

		await alert.getByRole('button', { name: 'Dismiss image upload error' }).click();
		await expect(alert).toBeHidden();
		await page.evaluate(async () => {
			await (
				window as Window & {
					row29674Editor?: { destroy(): Promise<void> };
				}
			).row29674Editor?.destroy();
		});
	});
});
