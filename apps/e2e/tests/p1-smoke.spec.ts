// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test';
import {
	clickToolbar,
	expectEditorHtmlIsParseable,
	getData,
	selectBlockRange,
	selectToolbarOption,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

test.describe('P1 inline formatting smoke gate', () => {
	test('basic inline toolbar buttons format independent selected ranges', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>ABCDEF</p>');

		await selectBlockRange(page, 0, 0, 2);
		await clickToolbar(page, 'Bold');
		await selectBlockRange(page, 0, 2, 4);
		await clickToolbar(page, 'Italic');
		await selectBlockRange(page, 0, 4, 6);
		await clickToolbar(page, 'Underline');

		const data = await getData(page);
		expect(data).toContain('<strong>AB</strong>');
		expect(data).toContain('<em>CD</em>');
		expect(data).toContain('<u>EF</u>');
		await expectEditorHtmlIsParseable(page);
	});

	test('script, font, color, highlight controls compose without leaking default markers', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>H2O RGB</p>');

		await selectBlockRange(page, 0, 1, 2);
		await clickToolbar(page, 'Subscript');
		await selectBlockRange(page, 0, 0, 1);
		await selectToolbarOption(page, 'Font Family', 'Georgia, serif');
		await selectBlockRange(page, 0, 4, 5);
		await selectToolbarOption(page, 'Font Color', '#ff0000');
		await selectBlockRange(page, 0, 6, 7);
		await selectToolbarOption(page, 'Highlight', 'yellowMarker');

		const data = await getData(page);
		expect(data).toContain('<sub>2</sub>');
		expect(data).toContain('font-family: Georgia, serif');
		expect(data).toContain('color: #ff0000');
		expect(data).toContain('ck-highlight-marker-yellow');
		expect(data).not.toContain('default');
		await expectEditorHtmlIsParseable(page);
	});
});
