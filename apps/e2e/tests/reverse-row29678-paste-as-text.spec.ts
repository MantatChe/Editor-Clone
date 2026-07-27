// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';

test.describe('reverse row 29678 / tinymce#9535 paste_as_text', () => {
	test('the compatibility option forces a rich browser clipboard payload through plain-text paste', async ({
		page,
	}) => {
		await page.goto('/');
		await page.evaluate(async () => {
			const urls = [
				'/@fs/Users/developer/editor-clone-project/packages/classic-editor/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/paragraph/src/index.ts',
				'/@fs/Users/developer/editor-clone-project/packages/clipboard/src/index.ts',
			];
			const [{ ClassicEditor }, { Paragraph }, { Clipboard }] = (await Promise.all(
				urls.map(url => import(/* @vite-ignore */ url)),
			)) as [
				{
					ClassicEditor: {
						create(
							source: HTMLElement,
							config: Record<string, unknown>,
						): Promise<{
							ui: { view: { editableView: { element: HTMLElement } } };
							getData(): string;
							destroy(): Promise<void>;
						}>;
					};
				},
				{ Paragraph: unknown },
				{ Clipboard: unknown },
			];
			const source = document.createElement('div');
			source.innerHTML = '<p></p>';
			document.body.append(source);
			const editor = await ClassicEditor.create(source, {
				plugins: [Paragraph, Clipboard],
				toolbar: { items: [] },
				paste_as_text: true,
			});
			const editable = editor.ui.view.editableView.element;
			editable.focus();
			const transfer = new DataTransfer();
			transfer.setData('text/html', '<p><strong>Bold</strong> <a href="https://example.test">link</a></p>');
			transfer.setData('text/plain', 'Bold link');
			const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
			Object.defineProperty(paste, 'clipboardData', { value: transfer });
			editable.dispatchEvent(paste);
			(window as Window & { row29678Editor?: typeof editor }).row29678Editor = editor;
		});

		const editable = page.locator('.ck-editor__editable');
		await expect(editable).toHaveText('Bold link');
		await expect(editable.locator('strong, a')).toHaveCount(0);
		const data = await page.evaluate(
			() => (window as Window & { row29678Editor?: { getData(): string } }).row29678Editor?.getData() ?? '',
		);
		expect(data).toBe('<p>Bold link</p>');

		await page.evaluate(async () => {
			await (
				window as Window & {
					row29678Editor?: { destroy(): Promise<void> };
				}
			).row29678Editor?.destroy();
		});
	});
});
