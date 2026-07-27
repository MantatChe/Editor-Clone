// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test';
import {
	clickToolbar,
	editable,
	expectEditorHtmlIsParseable,
	getData,
	selectToolbarOption,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

test.describe('P2 block feature smoke gate', () => {
	test('heading, block quote, and horizontal line affect only the intended blocks', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Title</p><p>Quote</p><p>After</p>');

		await setSelectionInBlock(page, 0, 0);
		await selectToolbarOption(page, 'Heading', 'heading2');
		await setSelectionInBlock(page, 1, 0);
		await clickToolbar(page, 'Block quote');
		await setSelectionInBlock(page, 2, 'end');
		await clickToolbar(page, 'Horizontal line');

		await expect(editable(page).locator('h2')).toHaveText('Title');
		await expect(editable(page).locator('blockquote')).toHaveText('Quote');
		await expect(editable(page).locator('hr')).toHaveCount(1);
		await expectEditorHtmlIsParseable(page);
	});

	test('alignment, indent, line-height, and style compose on one block', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Block style</p>');
		await setSelectionInBlock(page, 0, 'end');

		await selectToolbarOption(page, 'Alignment', 'right');
		await clickToolbar(page, 'Increase indent');
		await selectToolbarOption(page, 'Line height', '1.5');
		await selectToolbarOption(page, 'Style', 'lead');

		const data = await getData(page);
		expect(data).toContain('text-align:right');
		expect(data).toContain('margin-left:40px');
		expect(data).toContain('line-height:1.5');
		expect(data).toContain('editor-style-lead');
		await expectEditorHtmlIsParseable(page);
	});

	test('code block dropdown creates a syntax-highlighted plain-text code block', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>const value = "x";</p>');

		await selectToolbarOption(page, 'Code block language', 'javascript');
		await expect(editable(page).locator('pre')).toHaveAttribute('data-language', 'javascript');
		await expect(editable(page).locator('pre')).toHaveText('const value = "x";');
		const data = await getData(page);
		expect(data).toContain('language-javascript');
		await expectEditorHtmlIsParseable(page);
	});
});
