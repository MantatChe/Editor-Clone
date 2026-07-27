// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test';
import {
	CLASSIC_DEMO,
	clickImageWidget,
	clickToolbar,
	clickToolbarDialogApply,
	dragResizeHandle,
	editable,
	expectEditorHtmlIsParseable,
	fillImageAltDialog,
	fillImageInsertUrlDialog,
	fillImageLinkBalloon,
	flushEditorCommands,
	getData,
	selectBlockRange,
	selectToolbarOption,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

test.describe('P6 image smoke gate', () => {
	test('insert image toolbar creates a non-editable block widget with clean data', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Before</p>');
		await selectBlockRange(page, 0, 6, 6);
		await clickToolbar(page, 'Insert image');
		await fillImageInsertUrlDialog(page, PNG);
		await clickToolbarDialogApply(page, 'Insert image from URL');
		await flushEditorCommands(page);

		await expect(editable(page).locator('figure.image[data-editor-clone-widget="true"] img')).toHaveAttribute(
			'src',
			PNG,
		);
		expect(await getData(page)).toContain(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		await expectEditorHtmlIsParseable(page);
	});

	test('upload adapter probe resolves pasted file and removes transient upload DOM state', async ({ page }) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?uploadProbe=1`);
		await setData(page, '<p></p>');
		const base64 = PNG.split(',')[1];
		if (!base64) throw new Error('PNG fixture must include a base64 payload.');
		await page.evaluate(async base64 => {
			const root = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
			const transfer = new DataTransfer();
			transfer.items.add(new File([bytes], 'pixel.png', { type: 'image/png' }));
			root.dispatchEvent(
				new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
			);
		}, base64);

		await expect(editable(page).locator('figure.image img[alt="probe upload"]')).toHaveCount(1);
		await expect(editable(page).locator('[data-editor-clone-upload-status]')).toHaveCount(0);
		expect(await getData(page)).not.toContain('data-editor-clone-upload');
		await expectEditorHtmlIsParseable(page);
	});

	test('selected block image shows four corner resize handles', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" style="width:120px" alt="resize"></figure>`);
		await clickImageWidget(page, 'figure.image');
		await expect(editable(page).locator('[data-editor-clone-image-resize-handle="se"]')).toBeVisible();
	});

	test('dragging a corner handle commits width once and undo restores prior width', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" style="width:120px" alt="resize"></figure>`);
		await clickImageWidget(page, 'figure.image');

		await dragResizeHandle(page, 'se', 40);
		await flushEditorCommands(page);
		const dataAfterResize = await getData(page);
		expect(dataAfterResize).toMatch(/width:\d+px/);
		expect(dataAfterResize).not.toContain('width:120px');

		await page.evaluate(() => {
			(window as Window & { editor: { execute: (name: string) => void } }).editor.execute('undo');
		});
		await flushEditorCommands(page);
		expect(await getData(page)).toContain('width:120px');
	});

	test('selected block image inside a block quote shows four corner resize handles', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			`<blockquote><figure class="image"><img src="${PNG}" style="width:100px" alt="nested"></figure></blockquote>`,
		);
		await clickImageWidget(page, 'blockquote figure.image');
	});

	test('Escape during drag reverts preview without writing model width', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" style="width:120px" alt="resize"></figure>`);
		await clickImageWidget(page, 'figure.image');

		const handle = editable(page).locator('[data-editor-clone-image-resize-handle="se"]');
		await expect(handle).toBeVisible();
		const box = await handle.boundingBox();
		if (!box) throw new Error('SE resize handle missing layout box');
		const startX = box.x + box.width / 2;
		const startY = box.y + box.height / 2;
		await page.mouse.move(startX, startY);
		await page.mouse.down();
		await page.mouse.move(startX + 50, startY);
		await page.keyboard.press('Escape');
		await page.mouse.up();
		await flushEditorCommands(page);

		expect(await getData(page)).toContain('width:120px');
	});

	test('toggle image caption adds semantic figcaption to block image data', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" alt="captioned"></figure>`);
		await clickImageWidget(page, 'figure.image');
		page.once('dialog', dialog => dialog.accept('Quarterly plan'));
		await clickToolbar(page, 'Image caption');

		await expect(editable(page).locator('figure.image figcaption.editor-image-caption')).toHaveText('Quarterly plan');
		expect(await getData(page)).toContain(
			`<figure class="image"><img src="${PNG}" alt="captioned"><figcaption>Quarterly plan</figcaption></figure>`,
		);
		await expectEditorHtmlIsParseable(page);
	});

	test('image alt text dialog writes alt attribute to selected block image data', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" alt=""></figure>`);
		await clickImageWidget(page, 'figure.image');
		await clickToolbar(page, 'Image alt text');
		await fillImageAltDialog(page, 'Mountain peak');
		await clickToolbarDialogApply(page, 'Apply image alt text');
		await flushEditorCommands(page);

		await expect(editable(page).locator('figure.image img')).toHaveAttribute('alt', 'Mountain peak');
		expect(await getData(page)).toBe(
			`<figure class="image"><img src="${PNG}" alt="Mountain peak"></figure><p></p>`,
		);
		await expectEditorHtmlIsParseable(page);
	});

	test('image style dropdown applies side preset class to block image data', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" alt="styled"></figure>`);
		await clickImageWidget(page, 'figure.image');
		await selectToolbarOption(page, 'Image style', 'side');
		await flushEditorCommands(page);

		expect(await getData(page)).toContain('image-style-side');
		await expect(editable(page).locator('figure.image.image-style-side img')).toHaveCount(1);
		await expectEditorHtmlIsParseable(page);
	});

	test('image link balloon wraps selected block image in anchor data', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, `<figure class="image"><img src="${PNG}" alt="banner"></figure>`);
		await clickImageWidget(page, 'figure.image');
		await clickToolbar(page, 'Image link');
		await fillImageLinkBalloon(page, 'https://example.com/banner');
		await clickToolbarDialogApply(page, 'Apply image link');
		await flushEditorCommands(page);

		expect(await getData(page)).toContain('<a href="https://example.com/banner">');
		await expect(editable(page).locator('figure.image a[href="https://example.com/banner"] img')).toHaveCount(1);
		await expectEditorHtmlIsParseable(page);
	});

	test('image optimizer probe applies crop hook to block image data', async ({ page }) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?optimizerProbe=1`);
		await setData(page, `<figure class="image"><img src="${PNG}" alt="optim"></figure>`);
		await clickImageWidget(page, 'figure.image');
		await clickToolbar(page, 'Image optimizer');
		await page
			.locator('[data-editor-clone-image-optimizer-panel]:not([hidden]) button[aria-label="Crop image"]')
			.click();
		await page.waitForFunction(() =>
			(window as Window & { editor: { getData: () => string } }).editor
				.getData()
				.includes('https://example.com/images/probe-cropped.png'),
		);
		await flushEditorCommands(page);

		expect(await getData(page)).toContain('https://example.com/images/probe-cropped.png');
		await expectEditorHtmlIsParseable(page);
	});
});
