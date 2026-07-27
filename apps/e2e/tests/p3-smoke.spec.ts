// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test';
import {
	clickToolbar,
	editable,
	expectEditorHtmlIsParseable,
	getData,
	selectRootChildren,
	selectToolbarOption,
	setData,
	setSelectionInListItem,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

test.describe('P3 list feature smoke gate', () => {
	test('list creation, marker style, and list properties survive round-trip data output', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<ol><li>One</li><li>Two</li></ol>');
		await setSelectionInListItem(page, 0, 0, 'end');

		await selectToolbarOption(page, 'List style', 'lower-roman');
		await clickToolbar(page, 'List properties');
		await page.locator('input[aria-label="List start number"]').fill('4');
		await page.locator('input[aria-label="Reversed list"]').check();
		await clickToolbar(page, 'Apply list properties');

		const data = await getData(page);
		expect(data).toContain('<ol style="list-style-type:lower-roman" start="4" reversed="reversed">');
		expect(data).toContain('<li>One</li>');
		expect(data).toContain('<li>Two</li>');
		await expectEditorHtmlIsParseable(page);
	});

	test('todo list toggles checked state through visible checkbox label', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Task</p>');
		await selectRootChildren(page, 0, 1);
		await clickToolbar(page, 'To-do list');

		await editable(page)
			.locator('li label')
			.click({ position: { x: 6, y: 6 } });
		const data = await getData(page);
		expect(data).toContain('class="todo-list"');
		expect(data).toContain('checked="checked"');
		await expectEditorHtmlIsParseable(page);
	});

	test('todo list checkbox label toggles on repeated clicks', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Task</p>');
		await selectRootChildren(page, 0, 1);
		await clickToolbar(page, 'To-do list');

		const label = editable(page).locator('li label');
		await label.click({ position: { x: 6, y: 6 } });
		let data = await getData(page);
		expect(data).toContain('checked="checked"');

		await label.click({ position: { x: 6, y: 6 } });
		data = await getData(page);
		expect(data).not.toContain('checked="checked"');
		await expectEditorHtmlIsParseable(page);
	});

	test('legal-style multi-level numbering annotates nested list items', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<ol start="2"><li>A<ol><li>B<ol><li>C</li></ol></li></ol></li></ol>');
		await setSelectionInListItem(page, 0, 0, 0);
		await clickToolbar(page, 'Legal-style list');

		const numbers = await editable(page)
			.locator('li')
			.evaluateAll(items => items.map(item => item.getAttribute('data-editor-clone-list-number')));
		expect(numbers).toEqual(['2', '2.1', '2.1.1']);
		await expectEditorHtmlIsParseable(page);
	});
});
