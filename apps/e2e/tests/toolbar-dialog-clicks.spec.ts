// SPDX-License-Identifier: MIT

import { expect, test, type Locator } from '@playwright/test';
import {
	editable,
	fillImageAltDialog,
	fillImageInsertUrlDialog,
	getData,
	selectBlockRange,
	selectModelElement,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { clickPointerCenter } from './helpers/toolbar-pointer.js';

async function expectToolbarIconVisible(trigger: Locator, label: string): Promise<void> {
	await expect(trigger).toBeVisible();
	const icon = trigger.locator('.ck-button__icon svg');
	await expect(icon).toHaveCount(1);
	const box = await icon.boundingBox();
	expect(box?.width ?? 0, `${label} icon width`).toBeGreaterThan(4);
	expect(box?.height ?? 0, `${label} icon height`).toBeGreaterThan(4);
}

test.describe('toolbar dialog real pointer clicks', () => {
	test('hand-built dialog triggers expose non-zero SVG icons', async ({ page }) => {
		await waitForClassicEditor(page);

		const triggers = [
			page.locator('.ck-editor > .ck-toolbar .ck-link-dialog > button[aria-label="Link"]'),
			page.locator('.ck-bookmark-dialog > button[aria-label="Bookmark"]'),
			page.locator('.ck-list-properties-dialog > button[aria-label="List properties"]'),
			page.locator('.ck-image-insert-url-dialog > button[aria-label="Insert image"]'),
		];
		const labels = ['Link', 'Bookmark', 'List properties', 'Insert image'];

		for (let i = 0; i < triggers.length; i++) {
			await expectToolbarIconVisible(triggers[i]!, labels[i]!);
		}
	});

	test('Link dialog opens and applies through toolbar pointer clicks', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Open docs now</p>');
		await selectBlockRange(page, 0, 5, 9);

		await clickPointerCenter(
			page,
			page.locator('.ck-editor > .ck-toolbar .ck-link-dialog > button[aria-label="Link"]'),
		);
		await expect(page.locator('.ck-editor > .ck-toolbar .ck-link-dialog__panel:not([hidden])')).toBeVisible();

		await page
			.locator('.ck-editor > .ck-toolbar .ck-link-dialog__panel:not([hidden]) input[aria-label="Link URL"]')
			.fill('https://example.test/docs');
		await clickPointerCenter(
			page,
			page.locator(
				'.ck-editor > .ck-toolbar .ck-link-dialog__panel:not([hidden]) button[aria-label="Apply link"]',
			),
		);

		await expect.poll(() => getData(page)).toContain('<a href="https://example.test/docs"');
		expect(await getData(page)).toContain('>docs</a>');
	});

	test('Bookmark dialog inserts anchor through toolbar pointer clicks', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Section target</p>');
		await setSelectionInBlock(page, 0, 0);

		await clickPointerCenter(page, page.locator('.ck-bookmark-dialog > button[aria-label="Bookmark"]'));
		await expect(page.locator('.ck-bookmark-dialog__panel:not([hidden])')).toBeVisible();

		await page.locator('input[aria-label="Bookmark name"]').fill('intro');
		await clickPointerCenter(page, page.locator('.ck-bookmark-dialog__panel button[aria-label="Apply bookmark"]'));

		expect(await getData(page)).toBe('<p><a id="intro" class="ck-bookmark"></a>Section target</p>');
	});

	test('List properties label does not block Legal-style list pointer click', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<ol start="2"><li>A<ol><li>B<ol><li>C</li></ol></li></ol></li></ol>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(0);
				const item = list.getChild(0);
				writer.setSelection(writer.createPositionAt(item, 0));
			});
		});

		const listProps = page.locator('.ck-list-properties-dialog > button[aria-label="List properties"]');
		const legalList = page.locator('button[aria-label="Legal-style list"]');

		await expectToolbarIconVisible(listProps, 'List properties');
		await expect(legalList).toBeEnabled();
		await clickPointerCenter(page, legalList);

		await expect
			.poll(async () =>
				page.evaluate(() => {
					const ol = document.querySelector('[data-editor-clone-editable="true"] ol');
					return ol?.getAttribute('data-editor-clone-legal-list') ?? '';
				}),
			)
			.toBe('true');
	});

	test('List properties dialog applies start through pointer clicks', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<ol><li>One</li><li>Two</li></ol>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(0);
				const item = list.getChild(0);
				writer.setSelection(writer.createPositionAt(item, 'end'));
			});
		});

		await clickPointerCenter(
			page,
			page.locator('.ck-list-properties-dialog > button[aria-label="List properties"]'),
		);
		await expect(page.locator('.ck-list-properties-dialog__panel:not([hidden])')).toBeVisible();

		await page.locator('input[aria-label="List start number"]').fill('3');
		await page.locator('input[aria-label="Reversed list"]').check();
		await clickPointerCenter(page, page.locator('button[aria-label="Apply list properties"]'));

		expect(await getData(page)).toBe('<ol start="3" reversed="reversed"><li>One</li><li>Two</li></ol>');
	});

	test('Image toolbar dialogs respond to pointer clicks after widget selection', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<figure class="image"><img src="https://example.test/a.png" alt=""></figure>');
		await selectModelElement(page, 0);

		const editorToolbar = page.getByRole('toolbar', { name: 'Editor toolbar' });
		const contextualToolbar = page.getByRole('toolbar', { name: 'Contextual widget toolbar' });
		await expect(contextualToolbar).toBeVisible();

		const triggers = [
			editorToolbar.locator('.ck-image-alt-dialog > button[aria-label="Image alt text"]'),
			editorToolbar.locator('.ck-image-link-dialog > button[aria-label="Image link"]'),
			contextualToolbar.locator('.ck-image-alt-dialog > button[aria-label="Image alt text"]'),
			contextualToolbar.locator('.ck-image-link-dialog > button[aria-label="Image link"]'),
		];

		for (const trigger of triggers) {
			await expect(trigger).toBeEnabled();
			await expectToolbarIconVisible(trigger, (await trigger.getAttribute('aria-label')) ?? 'image');
		}

		await clickPointerCenter(
			page,
			contextualToolbar.locator('.ck-image-alt-dialog > button[aria-label="Image alt text"]'),
		);
		await fillImageAltDialog(page, 'Alt from click');
		const openAltPanel = page.locator('.ck-image-alt-dialog__panel:not([hidden])');
		await expect(openAltPanel).toHaveCount(1);
		await clickPointerCenter(page, openAltPanel.locator('button[aria-label="Apply image alt text"]'));

		expect(await getData(page)).toBe(
			'<figure class="image"><img src="https://example.test/a.png" alt="Alt from click"></figure><p></p>',
		);
	});

	test('Insert image dialog inserts from URL through pointer clicks', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 0);

		await clickPointerCenter(page, page.locator('.ck-image-insert-url-dialog > button[aria-label="Insert image"]'));
		await fillImageInsertUrlDialog(page, 'https://example.test/inserted.png', 'Inserted');
		await clickPointerCenter(
			page,
			page.locator('.ck-image-insert-url-dialog__panel button[aria-label="Insert image from URL"]'),
		);

		expect(await getData(page)).toContain(
			'<figure class="image"><img src="https://example.test/inserted.png" alt="Inserted"></figure>',
		);
	});

	test('Bold toggle applies to a DOM-selected range via pointer click', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Hello world</p>');

		const editableEl = editable(page);
		await editableEl.click();
		await page.keyboard.press('Home');
		await page.keyboard.down('Shift');
		for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
		await page.keyboard.up('Shift');

		const boldButton = page.getByRole('toolbar', { name: 'Editor toolbar' }).getByLabel('Bold', { exact: true });
		await clickPointerCenter(page, boldButton);
		await clickPointerCenter(page, boldButton);

		expect(await getData(page)).toBe('<p><strong>Hello</strong> world</p>');
	});
});
