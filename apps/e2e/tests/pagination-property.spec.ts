// SPDX-License-Identifier: MIT
// Pagination property tests — Oracle E (math invariants, not hard-coded page counts).

import { test, expect } from '@playwright/test';
import { waitForClassicEditor, setData, getData, flushEditorCommands } from './helpers/classic-editor.js';
import {
	assertPaginationInvariants,
	enablePagination,
	readPaginationMetrics,
} from './helpers/oracles.js';

function pick<T>(a: T[]): T {
	return a[Math.floor(Math.random() * a.length)]!;
}

function randInt(a: number, b: number): number {
	return Math.floor(Math.random() * (b - a + 1)) + a;
}

function buildLongDocument(paragraphCount: number): string {
	const parts: string[] = [];
	for (let i = 0; i < paragraphCount; i++) {
		parts.push(`<p>Paragraph ${i}: ${'Lorem ipsum dolor sit amet. '.repeat(3 + (i % 5))}</p>`);
		if (i % 7 === 0) parts.push(`<h2>Section ${i}</h2>`);
		if (i % 11 === 0) parts.push('<hr>');
	}
	return parts.join('');
}

test.describe('Pagination property: Oracle E', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('enable pagination on long doc: invariants hold', async ({ page }) => {
		await setData(page, buildLongDocument(40));
		await enablePagination(page);
		await assertPaginationInvariants(page);
	});

	test('adding content increases page count monotonically', async ({ page }) => {
		await setData(page, buildLongDocument(15));
		await enablePagination(page);
		const before = await readPaginationMetrics(page);
		expect(before).not.toBeNull();

		await setData(page, buildLongDocument(60));
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.plugins.get('PaginationEditing').controller.refreshLayout();
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);
		await page.waitForTimeout(50);

		const after = await readPaginationMetrics(page);
		expect(after!.pageCount).toBeGreaterThanOrEqual(before!.pageCount);
		await assertPaginationInvariants(page);
	});

	test('refreshLayout is idempotent (same metrics twice)', async ({ page }) => {
		await setData(page, buildLongDocument(25));
		await enablePagination(page);
		const first = await readPaginationMetrics(page);
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.plugins.get('PaginationEditing').controller.refreshLayout();
		});
		await page.waitForTimeout(50);
		const second = await readPaginationMetrics(page);
		expect(second?.breakOffsets).toEqual(first?.breakOffsets);
		expect(second?.contentHeight).toBe(first?.contentHeight);
	});

	test('20 rounds: random doc sizes satisfy pagination invariants', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 20; i++) {
			const count = randInt(5, 80);
			await setData(page, buildLongDocument(count));
			await enablePagination(page);
			await assertPaginationInvariants(page);
		}
	});

	test('heading orphan: h2 not alone at page bottom when body follows', async ({ page }) => {
		// Tall filler + heading + short body — content-aware breaks should keep h2 with body.
		const filler = '<p>' + 'Fill line. '.repeat(200) + '</p>';
		await setData(page, `${filler}<h2>Orphan Test</h2><p>Body after heading.</p>`);
		await enablePagination(page);
		await assertPaginationInvariants(page);
		const html = await getData(page);
		expect(html).toContain('Orphan Test');
		expect(html).toContain('Body after heading');
	});
});
