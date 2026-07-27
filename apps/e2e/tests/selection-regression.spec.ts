// SPDX-License-Identifier: MIT
// Real browser input regressions — one known bug per test, strong oracles.
// These use keyboard / beforeinput paths, not editor.model.change() shortcuts.

import { expect, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	getEditablePlainText,
	getToolbarPressed,
	setData,
	setSelectionInBlock,
	setSelectionInTableCellParagraph,
	setSelectionInBlockquoteParagraph,
	toolbarButton,
	waitForClassicEditor,
	waitForModelSelection,
} from './helpers/classic-editor.js';
import { executeEditor } from './helpers/editor-command.js';
import {
	focusLimitEditableBodyEnd,
	getParagraphChildOrder,
	getRootChildOrder,
	limitEditableExpectations,
	pressEnterAndType,
} from './helpers/limit-editable-keyboard.js';
import { attachPageDiagnostics, assertNoConsoleErrors } from './helpers/fuzz-harness.js';

const DEMO = `${CLASSIC_DEMO}?probes=1`;

test.describe('Selection regression — real keyboard paths', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page, DEMO);
	});

	test('Enter then type lands in a new paragraph, not appended to the previous line', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Hello</p>');
		await editable(page).click();
		await page.keyboard.press('End');
		await page.keyboard.press('Enter');
		await page.keyboard.type('World');
		await flushEditorCommands(page);

		const html = await getData(page);
		expect(html).toBe('<p>Hello</p><p>World</p>');
		expect(await getEditablePlainText(page)).toBe('HelloWorld');
		assertNoConsoleErrors(consoleErrors);
		await expectEditorHtmlIsParseable(page);
	});

	test('duplicate Enter then type still lands in the new paragraph', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Hello</p>');
		await editable(page).click();
		await page.keyboard.press('End');
		await page.keyboard.press('Enter');
		await page.keyboard.press('Enter');
		await page.keyboard.type('World');
		await flushEditorCommands(page);

		expect(await getData(page)).toBe('<p>Hello</p><p>World</p>');
		expect(await getEditablePlainText(page)).toBe('HelloWorld');
		assertNoConsoleErrors(consoleErrors);
	});

	test('typing after bold run inserts at caret end, not after the first plain character', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>H<strong>ello world.</strong></p>');
		await editable(page).click();
		await page.keyboard.press('End');
		await page.keyboard.type('xyz');
		await flushEditorCommands(page);

		const html = await getData(page);
		expect(html.replace(/\s+/g, ' ')).toContain('ello world.xyz');
		expect(html).not.toMatch(/Hxyz/i);
		expect(await getEditablePlainText(page)).toMatch(/Hello world\.xyz$/);
		assertNoConsoleErrors(consoleErrors);
	});

	test('typing inside bold does not duplicate characters outside the formatted run', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p><strong>Hello world.</strong></p>');
		await setSelectionInBlock(page, 0, 6);
		await page.keyboard.type('X');
		await flushEditorCommands(page);

		const plain = await getEditablePlainText(page);
		expect(plain).toBe('Hello Xworld.');
		expect(plain).not.toMatch(/X{2,}/);
		assertNoConsoleErrors(consoleErrors);
	});

	test('Backspace inside bold shrinks text without leaving a stuck expanded native selection', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p><strong>Hello world.</strong></p>');
		await editable(page).click();
		await page.keyboard.press('End');
		for (let i = 0; i < 3; i++) {
			await page.keyboard.press('Backspace');
		}
		await flushEditorCommands(page);

		expect(await getEditablePlainText(page)).toBe('Hello wor');
		const collapsed = await page.evaluate(() => {
			const sel = window.getSelection();
			return sel?.isCollapsed ?? false;
		});
		expect(collapsed).toBe(true);
		assertNoConsoleErrors(consoleErrors);
	});

	test('toolbar Bold state matches selection after native Shift+Arrow extension', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Hello world</p>');
		await editable(page).click();
		await page.keyboard.press('Home');
		await page.keyboard.press('Shift+ArrowRight');
		await page.keyboard.press('Shift+ArrowRight');
		await page.keyboard.press('Shift+ArrowRight');
		await page.keyboard.press('Shift+ArrowRight');
		await page.keyboard.press('Shift+ArrowRight');

		await expect
			.poll(async () =>
				page.evaluate(
					() =>
						!(window as Window & { editor: { model: { selection: { isCollapsed: boolean } } } }).editor
							.model.selection.isCollapsed,
				),
			)
			.toBe(true);

		await toolbarButton(page, 'Bold').click();
		await flushEditorCommands(page);

		const html = await getData(page);
		expect(html).toMatch(/<strong>Hello<\/strong>/);
		expect(await getToolbarPressed(page, 'Bold')).toBe(true);
		assertNoConsoleErrors(consoleErrors);
	});

	test('drag selection that starts outside the editor does not focus or select editor text', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Editor text</p>');
		await page.evaluate(() => {
			const editableElement = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]');
			let outside = document.querySelector<HTMLElement>('[data-external-selection-start="below"]');
			if (!outside) {
				outside = document.createElement('p');
				outside.setAttribute('data-external-selection-start', 'below');
			}
			outside.textContent = 'Outside paragraph below editor for drag selection';
			outside.style.cssText = 'display: inline-block; margin: 40px 0 0; font-size: 18px;';
			editableElement?.insertAdjacentElement('afterend', outside);
		});

		const outside = page.locator('[data-external-selection-start="below"]');
		const outsideBox = await outside.boundingBox();
		const editorBox = await editable(page).boundingBox();
		expect(outsideBox).not.toBeNull();
		expect(editorBox).not.toBeNull();

		await page.mouse.move(outsideBox!.x + outsideBox!.width - 4, outsideBox!.y + outsideBox!.height / 2);
		await page.mouse.down();
		await page.mouse.move(editorBox!.x + editorBox!.width / 2, editorBox!.y + editorBox!.height / 2, { steps: 12 });
		await page.mouse.up();
		await flushEditorCommands(page);

		const state = await page.evaluate(() => {
			const editableElement = document.querySelector('[data-editor-clone-editable="true"]');
			const selection = String(window.getSelection?.() ?? '');
			return {
				activeIsEditable: document.activeElement === editableElement,
				selection,
			};
		});

		expect(state.activeIsEditable).toBe(false);
		expect(state.selection).toContain('Outside paragraph');
		expect(state.selection).not.toBe('Editor text');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Backspace at the start of a blockquote paragraph keeps the quote content intact', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<blockquote><p>Inside quote</p></blockquote>');
		const paragraph = editable(page).locator('blockquote p').first();
		await paragraph.click();
		await page.keyboard.press('Home');
		await page.keyboard.press('Backspace');
		await flushEditorCommands(page);

		expect(await getEditablePlainText(page)).toBe('Inside quote');
		expect(await getData(page)).toBe('<blockquote><p>Inside quote</p></blockquote>');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter then type inside blockquote stays in the quote body', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<blockquote><p>Line</p></blockquote>');
		const paragraph = editable(page).locator('blockquote p').first();
		await paragraph.click();
		await page.keyboard.press('End');
		await pressEnterAndType(page, 'Two');

		expect(await getData(page)).toBe('<blockquote><p>Line</p><p>Two</p></blockquote>');
		expect(await getEditablePlainText(page)).toBe('LineTwo');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter mid-paragraph inside blockquote splits inside the quote', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<blockquote><p>Hello world</p></blockquote>');
		await setSelectionInBlockquoteParagraph(page, 5);
		await pressEnterAndType(page, 'X');

		expect(await getData(page)).toBe('<blockquote><p>Hello</p><p>X world</p></blockquote>');
		expect(await getEditablePlainText(page)).toBe('HelloX world');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter then type inside details content stays in the details body', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 0);
		await executeEditor(page, 'insertDetails', { summary: 'Summary', content: 'Body', collapsed: false });
		await focusLimitEditableBodyEnd(page, 'details');
		await pressEnterAndType(page, 'Next');

		const { htmlPattern, plainPattern } = limitEditableExpectations('details');
		expect(await getData(page)).toMatch(htmlPattern);
		expect(await getEditablePlainText(page)).toMatch(plainPattern);
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter then type inside a list item stays in the list', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<ul><li>One</li></ul>');
		const item = editable(page).locator('ul li').first();
		await item.click();
		await page.keyboard.press('End');
		await pressEnterAndType(page, 'Two');

		expect(await getData(page)).toMatch(/<ul>[\s\S]*<li>One<\/li><li>Two<\/li>[\s\S]*<\/ul>/);
		expect(await getEditablePlainText(page)).toBe('OneTwo');
		assertNoConsoleErrors(consoleErrors);
	});

	test('typing after inline math keeps a single formula and places new text after it', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Prefix </p>');
		await setSelectionInBlock(page, 0, 'end');
		await executeEditor(page, 'math', { source: 'E=mc^2', display: 'inline' });
		await page.keyboard.type('suffix');
		await flushEditorCommands(page);

		expect(await getParagraphChildOrder(page)).toEqual(['Prefix ', 'math', 'suffix']);
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter mid-paragraph splits and types into the trailing block', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Hello world</p>');
		await setSelectionInBlock(page, 0, 5);
		await pressEnterAndType(page, 'X');

		expect(await getData(page)).toBe('<p>Hello</p><p>X world</p>');
		expect(await getEditablePlainText(page)).toBe('HelloX world');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Backspace beside a preserved HTML comment deletes text, not the whole paragraph', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Before<!-- note -->After</p>');
		const paragraph = editable(page).locator('p').first();
		await paragraph.click();
		await page.keyboard.press('End');
		await page.keyboard.press('Backspace');
		await flushEditorCommands(page);

		expect(await getEditablePlainText(page)).toBe('BeforeAfte');
		expect(await getData(page)).toMatch(/Before<!-- note -->Afte/);
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter then type inside admonition content stays in the callout body', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 0);
		await executeEditor(page, 'insertAdmonition', { type: 'note', title: 'Title', content: 'Body' });
		await focusLimitEditableBodyEnd(page, 'admonition');
		await pressEnterAndType(page, 'More');

		const { htmlPattern, plainPattern } = limitEditableExpectations('admonition');
		expect(await getData(page)).toMatch(htmlPattern);
		expect(await getEditablePlainText(page)).toMatch(plainPattern);
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter mid-list-item splits and types into the trailing item', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<ul><li>OneTwo</li></ul>');
		const item = editable(page).locator('ul > li').first();
		await item.click();
		await page.keyboard.press('Home');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await waitForModelSelection(page, { parent: 'listItem', offset: 3 });
		await pressEnterAndType(page, 'X');

		expect(await getData(page)).toBe('<ul><li>One</li><li>XTwo</li></ul>');
		expect(await getEditablePlainText(page)).toBe('OneXTwo');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter then type inside a table cell stays in the table', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<table><tr><td><p>Cell</p></td></tr></table>');
		await setSelectionInTableCellParagraph(page, 0, 0, 'end');
		await pressEnterAndType(page, 'Next');

		expect(await getData(page)).toMatch(
			/<table>[\s\S]*<td>[\s\S]*<p>Cell<\/p><p>Next<\/p>[\s\S]*<\/td>[\s\S]*<\/table>/,
		);
		expect(await getEditablePlainText(page)).toBe('CellNext');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter mid-paragraph in a table cell splits inside the cell', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<table><tr><td><p>Hello world</p></td></tr></table>');
		await setSelectionInTableCellParagraph(page, 0, 0, 5);
		await pressEnterAndType(page, 'X');

		expect(await getData(page)).toMatch(
			/<table>[\s\S]*<td>[\s\S]*<p>Hello<\/p><p>X world<\/p>[\s\S]*<\/td>[\s\S]*<\/table>/,
		);
		expect(await getEditablePlainText(page)).toBe('HelloX world');
		assertNoConsoleErrors(consoleErrors);
	});

	test('duplicate Enter then type inside details content stays in the details body', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 0);
		await executeEditor(page, 'insertDetails', { summary: 'Summary', content: 'Body', collapsed: false });
		await focusLimitEditableBodyEnd(page, 'details');
		await page.keyboard.press('Enter');
		await page.keyboard.press('Enter');
		await page.keyboard.type('Next');
		await flushEditorCommands(page);

		const { htmlPattern, plainPattern } = limitEditableExpectations('details');
		expect(await getData(page)).toMatch(htmlPattern);
		expect(await getEditablePlainText(page)).toMatch(plainPattern);
		assertNoConsoleErrors(consoleErrors);
	});

	test('duplicate Enter then type inside admonition content stays in the callout body', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 0);
		await executeEditor(page, 'insertAdmonition', { type: 'note', title: 'Title', content: 'Body' });
		await focusLimitEditableBodyEnd(page, 'admonition');
		await page.keyboard.press('Enter');
		await page.keyboard.press('Enter');
		await page.keyboard.type('More');
		await flushEditorCommands(page);

		const { htmlPattern, plainPattern } = limitEditableExpectations('admonition');
		expect(await getData(page)).toMatch(htmlPattern);
		expect(await getEditablePlainText(page)).toMatch(plainPattern);
		assertNoConsoleErrors(consoleErrors);
	});

	test('duplicate Enter then type inside a table cell stays in the table', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<table><tr><td><p>Cell</p></td></tr></table>');
		await setSelectionInTableCellParagraph(page, 0, 0, 'end');
		await page.keyboard.press('Enter');
		await page.keyboard.press('Enter');
		await page.keyboard.type('Next');
		await flushEditorCommands(page);

		expect(await getData(page)).toMatch(
			/<table>[\s\S]*<td>[\s\S]*<p>Cell<\/p><p>Next<\/p>[\s\S]*<\/td>[\s\S]*<\/table>/,
		);
		expect(await getEditablePlainText(page)).toBe('CellNext');
		assertNoConsoleErrors(consoleErrors);
	});

	test('Enter mid nested list item keeps split content inside the nested list', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<ul><li>Outer<ul><li>Inner</li></ul></li></ul>');
		const inner = editable(page).locator('ul ul > li').first();
		await inner.click();
		await page.keyboard.press('Home');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await waitForModelSelection(page, { parent: 'listItem', offset: 3 });
		await pressEnterAndType(page, 'X');

		expect(await getData(page)).toBe(
			'<ul><li><p>Outer</p><ul><li>Inn<ul><li>Xer</li></ul></li></ul></li></ul>',
		);
		expect(await getEditablePlainText(page)).toBe('OuterInnXer');
		assertNoConsoleErrors(consoleErrors);
	});

	test('typing after block math inserts suffix in a following paragraph', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		await setData(page, '<p>Prefix </p>');
		await setSelectionInBlock(page, 0, 'end');
		await executeEditor(page, 'math', { source: 'E=mc^2', display: 'block' });
		await flushEditorCommands(page);
		await page.keyboard.type('suffix');
		await flushEditorCommands(page);

		expect(await getRootChildOrder(page)).toEqual(['paragraph', 'math', 'paragraph']);
		expect(await getParagraphChildOrder(page, 2)).toEqual(['suffix']);
		expect(await getData(page)).toMatch(/<p>suffix<\/p>/);
		assertNoConsoleErrors(consoleErrors);
	});
});
