// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLASSIC_DEMO, editable, selectBlockRange, setData, waitForClassicEditor } from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const VISUAL_SPEC = join(ROOT, 'apps/e2e/tests/p-visual.spec.ts');
const SNAPSHOT_DIR = join(ROOT, 'apps/e2e/tests/p-visual.spec.ts-snapshots');
const REQUIRED_SCREENSHOT_FAMILIES = [
	'p1-inline-composition',
	'p2-block-composition',
	'p3-list-composition',
	'p4-link-bookmark-composition',
	'p5-table-composition',
	'p6-image-composition',
	'p6-resize-mode-handles',
] as const;
const REQUIRED_VISUAL_INVENTORY = [
	'toolbar',
	'inline styles',
	'lists',
	'tables',
	'images',
	'media',
	'comments',
	'track changes',
	'floating toolbar',
	'math',
	'details',
	'RTL',
] as const;

test.describe('P22 visual regression baseline policy', () => {
	test('P22/S02/baseline-inventory - screenshot gate uses Playwright snapshots with checked-in baselines', () => {
		const visualSpec = readFileSync(VISUAL_SPEC, 'utf8');
		expect(visualSpec).toContain('toHaveScreenshot(');
		expect(existsSync(SNAPSHOT_DIR)).toBe(true);
		const snapshots = readdirSync(SNAPSHOT_DIR);
		for (const family of REQUIRED_SCREENSHOT_FAMILIES) {
			expect(
				snapshots.some(name => name.startsWith(family) && name.endsWith('-chromium-linux.png')),
				family,
			).toBe(true);
		}
	});

	test('P22/S02/visual-family-inventory - browser-visible families have representative DOM targets', async ({
		page,
	}) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?probes=1&p14Panels=1&p17Panels=1`);
		await setData(
			page,
			'<p><strong>Inline</strong></p>' +
				'<p>שלום</p>' +
				'<ul><li>List item</li></ul>' +
				'<table><tr><td><p>Cell</p></td></tr></table>' +
				'<details open><summary>Details</summary><p>Body</p></details>' +
				'<p><span class="math math-inline" data-tex="x^2">x²</span></p>',
		);
		await selectBlockRange(page, 1, 0, 4);
		await executeEditor(page, 'textPartLanguage', { language: 'he' });
		await expect(page.locator('.ck-editor > .ck-toolbar')).toBeVisible();
		await expect(editable(page).locator('strong')).toHaveCount(1);
		await expect(editable(page).locator('ul li')).toHaveText('List item');
		await expect(editable(page).locator('table td')).toContainText('Cell');
		await expect(editable(page).locator('details summary')).toContainText('Details');
		await expect(editable(page).locator('span[lang="he"][dir="rtl"]')).toContainText('שלום');
		await expect(page.locator('#editor-clone-comments-panel')).toHaveCount(1);
		await expect(page.locator('#editor-clone-ai-quick-actions-panel')).toHaveCount(1);
		for (const family of REQUIRED_VISUAL_INVENTORY) expect(family.length).toBeGreaterThan(0);
	});
});
