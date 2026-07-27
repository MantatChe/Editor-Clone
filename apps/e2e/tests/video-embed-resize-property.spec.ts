// SPDX-License-Identifier: MIT
// Video/media embed resize property tests — Oracle D (width geometry, not tag checks).
// Media embeds resize width-only (iframe height is provider-controlled), so we do NOT
// assert aspect-ratio preservation here — that oracle applies to raster images only.

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	setSelectionInBlock,
	flushEditorCommands,
	editable,
	selectMediaEmbedInModel,
	insertMediaEmbed,
} from './helpers/classic-editor.js';
import {
	assertMediaEmbedModelWidth,
	assertMediaEmbedWidthNear,
	readMediaEmbedGeometry,
} from './helpers/oracles.js';

const EMBED_URLS = [
	{ label: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
	{ label: 'vimeo', url: 'https://vimeo.com/123456789' },
] as const;

test.describe('Video embed resize: Oracle D geometry', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	for (const { label, url } of EMBED_URLS) {
		test(`${label}: insert loads iframe with non-zero display box`, async ({ page }) => {
			await setData(page, '<p>&nbsp;</p>');
			await setSelectionInBlock(page, 0, 'end');
			await insertMediaEmbed(page, url);
			await expect(editable(page).locator('.media-embed iframe')).toHaveCount(1);
			const geo = await readMediaEmbedGeometry(page);
			expect(geo?.displayWidth).toBeGreaterThan(50);
			expect(geo?.displayHeight).toBeGreaterThan(30);
		});

		test(`${label}: resize command sets display width near target`, async ({ page }) => {
			await setData(page, '<p>Video</p>');
			await setSelectionInBlock(page, 0, 'end');
			await insertMediaEmbed(page, url);

			await selectMediaEmbedInModel(page);
			await page.evaluate(() => {
				const ed = (window as any).editor;
				ed.execute('resizeMediaEmbed', { width: '520px' });
				ed.editing.forceRender();
			});
			await flushEditorCommands(page);

			await assertMediaEmbedModelWidth(page, '520px');
			await assertMediaEmbedWidthNear(page, 520, 40);
		});

		test(`${label}: sequential resize commands increase model width`, async ({ page }) => {
			await setData(page, '<p>Video</p>');
			await setSelectionInBlock(page, 0, 'end');
			await insertMediaEmbed(page, url);
			await selectMediaEmbedInModel(page);
			await page.evaluate(() => {
				const ed = (window as any).editor;
				ed.execute('resizeMediaEmbed', { width: '280px' });
				ed.editing.forceRender();
			});
			await flushEditorCommands(page);
			const w1 = parseInt((await readMediaEmbedGeometry(page))!.modelWidth ?? '0', 10);

			await selectMediaEmbedInModel(page);
			await page.evaluate(() => {
				const ed = (window as any).editor;
				ed.execute('resizeMediaEmbed', { width: '360px' });
				ed.editing.forceRender();
			});
			await flushEditorCommands(page);
			const w2 = parseInt((await readMediaEmbedGeometry(page))!.modelWidth ?? '0', 10);
			expect(w2).toBeGreaterThan(w1);
			await assertMediaEmbedWidthNear(page, 360, 40);
		});
	}

	test('20 rounds: resize command widths track model attribute', async ({ page }) => {
		test.setTimeout(120_000);
		await setData(page, '<p>Video</p>');
		await setSelectionInBlock(page, 0, 'end');
		await insertMediaEmbed(page, EMBED_URLS[0]!.url);

		const widths = [320, 400, 480, 560, 640];
		for (let i = 0; i < 20; i++) {
			const w = widths[i % widths.length]!;
			await selectMediaEmbedInModel(page);
			await page.evaluate(width => {
				const ed = (window as any).editor;
				ed.execute('resizeMediaEmbed', { width: `${width}px` });
				ed.editing.forceRender();
			}, w);
			await flushEditorCommands(page);
			await assertMediaEmbedModelWidth(page, `${w}px`);
			await assertMediaEmbedWidthNear(page, w, 50);
		}
	});

	test('insertMediaEmbed preserves provider URL in iframe src', async ({ page }) => {
		const url = EMBED_URLS[0]!.url;
		await setData(page, '<p>&nbsp;</p>');
		await setSelectionInBlock(page, 0, 'end');
		await insertMediaEmbed(page, url);
		await expect(editable(page).locator('.media-embed iframe')).toHaveCount(1);
		const src = await page.evaluate(() => {
			const iframe = document.querySelector('[data-editor-clone-editable="true"] .media-embed iframe');
			return iframe instanceof HTMLIFrameElement ? iframe.src : '';
		});
		expect(src.includes('youtube.com/embed')).toBe(true);
	});
});
