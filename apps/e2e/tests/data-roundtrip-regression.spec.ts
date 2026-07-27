// SPDX-License-Identifier: MIT
// Data round-trip regressions — catches getData/setData normalization drift.

import { test } from '@playwright/test';
import { getData, setData, waitForClassicEditor } from './helpers/classic-editor.js';
import { assertRoundTripStable } from './helpers/oracles.js';

test.describe('Data round-trip regression', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('simple paragraph survives setData(getData())', async ({ page }) => {
		await setData(page, '<p>Hello world</p>');
		await assertRoundTripStable(page, await getData(page));
	});

	test('nested fontColor spans survive setData(getData())', async ({ page }) => {
		await setData(page, '<p><span style="color:#1a73e8"><strong>Title</strong></span></p>');
		await assertRoundTripStable(page, await getData(page));
	});
});
