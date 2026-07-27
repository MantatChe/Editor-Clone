// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

const ONE_PIXEL_WEBP = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==', 'base64');

test.describe('reverse row 29680 / tinymce#9537 custom animated emoticons', () => {
	test('a configured WebP emoticon loads in the picker and inserts as preserved inline image content', async ({
		page,
	}) => {
		await page.route('**/row29680/party-parrot.webp', route =>
			route.fulfill({
				status: 200,
				contentType: 'image/webp',
				body: ONE_PIXEL_WEBP,
			}),
		);
		await page.goto('/');

		await page.evaluate(async () => {
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/classic-editor/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/typing/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/emoji/src/index.ts',
			];
			const [{ ClassicEditor }, { Paragraph }, { Typing }, { Emoji }] = (await Promise.all(
				urls.map(url => import(/* @vite-ignore */ url)),
			)) as [
				{
					ClassicEditor: {
						create(
							source: HTMLElement,
							config: Record<string, unknown>,
						): Promise<{
							model: {
								getRoot(name: string): {
									getChild(index: number): unknown;
								} | null;
								change(
									callback: (writer: {
										createPositionAt(item: unknown, offset: 'end'): unknown;
										setSelection(position: unknown): void;
									}) => void,
								): void;
							};
							getData(): string;
							destroy(): Promise<void>;
						}>;
					};
				},
				{ Paragraph: unknown },
				{ Typing: unknown },
				{ Emoji: unknown },
			];
			const source = document.createElement('div');
			source.innerHTML = '<p>Celebrate </p>';
			document.body.append(source);
			const editor = await ClassicEditor.create(source, {
				plugins: [Paragraph, Typing, Emoji],
				toolbar: { items: ['emoji'] },
				emoji: {
					definitions: [
						{
							id: 'party-parrot',
							name: 'Party Parrot',
							keywords: ['party', 'animated', 'parrot'],
							imageUrl: new URL('/row29680/party-parrot.webp', location.href).toString(),
							alt: 'Party parrot',
							width: 28,
							height: 28,
						},
					],
				},
			});
			const paragraph = editor.model.getRoot('main')!.getChild(0);
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			});
			(window as Window & { row29680Editor?: typeof editor }).row29680Editor = editor;
		});

		await page.getByRole('button', { name: 'Emoji', exact: true }).click();
		const option = page.getByRole('option', { name: 'Party Parrot', exact: true });
		await expect(option).toBeVisible();
		await expect(option.locator('img')).toHaveAttribute('src', /\/row29680\/party-parrot\.webp$/);
		await option.click();

		const inserted = page.locator('.ck-editor__editable img.editor-custom-emoji');
		await expect(inserted).toHaveCount(1);
		await expect(inserted).toHaveAttribute('data-editor-emoji-id', 'party-parrot');
		await expect(inserted).toHaveAttribute('alt', 'Party parrot');
		await expect.poll(() => inserted.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1);
		const data = await page.evaluate(
			() => (window as Window & { row29680Editor?: { getData(): string } }).row29680Editor?.getData() ?? '',
		);
		expect(data).toContain('class="editor-custom-emoji"');
		expect(data).toContain('data-editor-emoji-id="party-parrot"');
		expect(data).toContain('/row29680/party-parrot.webp');

		await page.evaluate(async () => {
			await (
				window as Window & {
					row29680Editor?: { destroy(): Promise<void> };
				}
			).row29680Editor?.destroy();
		});
	});
});
