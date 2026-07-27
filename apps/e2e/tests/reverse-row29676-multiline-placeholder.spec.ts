// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

test.describe('reverse row 29676 / tinymce#9529 multiline placeholder', () => {
	test('an actual newline remains visible in the empty editor placeholder', async ({ page }) => {
		await page.goto('/');
		await page.evaluate(async () => {
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/classic-editor/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/placeholder/src/index.ts',
			];
			const [{ ClassicEditor }, { Paragraph }, { Placeholder }] = (await Promise.all(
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
				{ Placeholder: unknown },
			];
			const source = document.createElement('div');
			source.innerHTML = '<p></p>';
			document.body.append(source);
			const editor = await ClassicEditor.create(source, {
				plugins: [Paragraph, Placeholder],
				toolbar: { items: [] },
				placeholder: 'First line\nSecond line',
			});
			(window as Window & { row29676Editor?: typeof editor }).row29676Editor = editor;
		});

		const paragraph = page.locator('.ck-editor__editable p[data-editor-clone-placeholder-empty="true"]');
		await expect(paragraph).toHaveAttribute('data-editor-clone-placeholder', 'First line\nSecond line');
		await expect(paragraph).toHaveAttribute('aria-placeholder', 'First line\nSecond line');
		expect(await paragraph.evaluate(element => getComputedStyle(element, '::before').whiteSpace)).toBe('pre-wrap');
		expect(
			await page.evaluate(() =>
				(window as Window & { row29676Editor?: { getData(): string } }).row29676Editor?.getData(),
			),
		).toBe('<p></p>');

		await page.evaluate(async () => {
			await (
				window as Window & {
					row29676Editor?: { destroy(): Promise<void> };
				}
			).row29676Editor?.destroy();
		});
	});
});
