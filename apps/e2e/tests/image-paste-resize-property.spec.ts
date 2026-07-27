// SPDX-License-Identifier: MIT
// Image paste + resize property tests — Oracle D (geometry, not tag checks).

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	pasteHtml,
	editable,
	clickImageWidget,
	dragResizeHandle,
	flushEditorCommands,
} from './helpers/classic-editor.js';
import {
	assertImageAspectPreserved,
	assertImageNaturalSizeStable,
	imagePixelHash,
	readImageGeometry,
} from './helpers/oracles.js';

async function canvasDataUrl(page: import('@playwright/test').Page, w: number, h: number): Promise<string> {
	return page.evaluate(
		([width, height]) => {
			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d')!;
			ctx.fillStyle = `rgb(${width % 255}, ${height % 255}, 128)`;
			ctx.fillRect(0, 0, width, height);
			return canvas.toDataURL('image/png');
		},
		[w, h] as [number, number],
	);
}

const IMAGE_CASES = [
	{ label: 'tiny-square', w: 2, h: 2 },
	{ label: 'rect', w: 100, h: 50 },
] as const;

test.describe('Image paste + resize: Oracle D geometry', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	for (const imgCase of IMAGE_CASES) {
		test(`${imgCase.label}: paste loads with correct natural dimensions`, async ({ page }) => {
			const src = await canvasDataUrl(page, imgCase.w, imgCase.h);
			await setData(page, '<p>&nbsp;</p>');
			await editable(page).click();
			await pasteHtml(page, `<p><img src="${src}" alt="${imgCase.label}"></p>`);
			await page.waitForFunction(
				() => {
					const img = document.querySelector('[data-editor-clone-editable="true"] img');
					return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
				},
				undefined,
				{ timeout: 10_000 },
			);
			const geo = await readImageGeometry(page, '[data-editor-clone-editable="true"] img');
			expect(geo?.complete).toBe(true);
			expect(geo?.naturalWidth).toBe(imgCase.w);
			expect(geo?.naturalHeight).toBe(imgCase.h);
		});

		test(`${imgCase.label}: corner resize preserves aspect ratio + natural size + pixel hash`, async ({
			page,
		}) => {
			const src = await canvasDataUrl(page, imgCase.w, imgCase.h);
			await setData(page, '<p>&nbsp;</p>');
			await editable(page).click();
			await pasteHtml(page, `<figure class="image"><img src="${src}" alt="${imgCase.label}"></figure>`);
			await page.waitForFunction(
				() => {
					const img = document.querySelector('[data-editor-clone-editable="true"] img');
					return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
				},
				undefined,
				{ timeout: 10_000 },
			);

			const beforeGeo = await readImageGeometry(page, '[data-editor-clone-editable="true"] img');
			expect(beforeGeo).not.toBeNull();
			const hashBefore = await imagePixelHash(page, '[data-editor-clone-editable="true"] img');
			expect(hashBefore).not.toBeNull();

			await clickImageWidget(page);
			await dragResizeHandle(page, 'se', 40);
			await flushEditorCommands(page);

			await assertImageAspectPreserved(page, '[data-editor-clone-editable="true"] img', 0.05);
			await assertImageNaturalSizeStable(page, '[data-editor-clone-editable="true"] img', beforeGeo!);

			const hashAfter = await imagePixelHash(page, '[data-editor-clone-editable="true"] img');
			expect(hashAfter).toBe(hashBefore);
		});
	}

	test('30 rounds: random horizontal resize deltas preserve aspect', async ({ page }) => {
		test.setTimeout(120_000);
		const src = await canvasDataUrl(page, 100, 50);
		await setData(page, `<figure class="image"><img src="${src}" alt="fuzz"></figure>`);
		await page.waitForFunction(
			() => {
				const img = document.querySelector('[data-editor-clone-editable="true"] img');
				return img instanceof HTMLImageElement && img.complete;
			},
			undefined,
			{ timeout: 10_000 },
		);
		const before = await readImageGeometry(page, '[data-editor-clone-editable="true"] img');

		for (let i = 0; i < 30; i++) {
			await clickImageWidget(page);
			const delta = Math.floor(Math.random() * 80) - 40;
			const corner = (['nw', 'ne', 'se', 'sw'] as const)[i % 4]!;
			await dragResizeHandle(page, corner, delta);
			await flushEditorCommands(page);
			await assertImageAspectPreserved(page, '[data-editor-clone-editable="true"] img', 0.06);
		}

		await assertImageNaturalSizeStable(page, '[data-editor-clone-editable="true"] img', before!);
	});
});
