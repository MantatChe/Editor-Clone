// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test';
import {
	clickToolbar,
	editable,
	expectEditorHtmlIsParseable,
	getData,
	setData,
	setSelectionInBlock,
	setSelectionInListItem,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { refreshCommands, selectFirstTableCell } from './helpers/table-context.js';

test.describe('P5 table smoke gate', () => {
	test('Shift+Enter in a list item keeps its hard break after ArrowDown', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<ol><li>content</li><li>second</li></ol>');
		await setSelectionInListItem(page, 0, 0, 'end');

		await page.keyboard.press('Shift+Enter');
		await expect.poll(async () => getData(page)).toBe('<ol><li>content<br></li><li>second</li></ol>');

		await page.keyboard.press('ArrowDown');
		await expect.poll(async () => getData(page)).toBe('<ol><li>content<br></li><li>second</li></ol>');
		await expectEditorHtmlIsParseable(page);
	});

	test('Backspace at the start of the first heading resets it to a paragraph', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<h1>Heading</h1><p>Next</p>');
		await setSelectionInBlock(page, 0, 0);

		await page.keyboard.press('Backspace');

		await expect.poll(async () => getData(page)).toBe('<p>Heading</p><p>Next</p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('table insert button inserts a 2x2 table from normal text', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>before text</p>');
		await setSelectionInBlock(page, 0, 'end');

		const insertButton = page.getByRole('button', { name: /Tbl|Insert 2×2 table/ });
		await expect(insertButton).toBeVisible();
		await expect(insertButton).toBeEnabled();
		await insertButton.click();

		await expect(editable(page).locator('table')).toHaveCount(1);
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(2);
		await expect(editable(page).locator('table td')).toHaveCount(4);
		await expectEditorHtmlIsParseable(page);
	});

	test('toolbar inserts a table and row column commands mutate it', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 0);
		await clickToolbar(page, 'Insert 2×2 table');
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(2);

		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectFirstTableCell(page);
		await executeTableCommand(page, 'insertTableRowBelow');
		await selectFirstTableCell(page);
		await executeTableCommand(page, 'insertTableColumnRight');

		expect(await getData(page)).toBe(
			'<table><tr><td><p>A</p></td><td><p></p></td><td><p>B</p></td></tr><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);
		await expectEditorHtmlIsParseable(page);
	});

	test('row/column delete keeps remaining geometry valid', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p></p>');
		await setSelectionInBlock(page, 0, 0);
		await clickToolbar(page, 'Insert 2×2 table');
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(2);

		await selectTableCell(page, 0, 1);
		await executeTableCommand(page, 'deleteTableColumn');
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(1);
		expect(await getData(page)).toBe(
			'<p></p><table><tr><td><p></p></td></tr><tr><td><p></p></td></tr></table><p></p>',
		);

		await selectTableCell(page, 1, 0);
		await executeTableCommand(page, 'deleteTableRow');
		await expect(editable(page).locator('table tr')).toHaveCount(1);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(1);
		expect(await getData(page)).toBe('<p></p><table><tr><td><p></p></td></tr></table><p></p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('insert row above / column left insert from existing table edges', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectTableCell(page, 0, 0);

		await executeTableCommand(page, 'insertTableRowAbove');
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(2);

		await executeTableCommand(page, 'insertTableColumnLeft');
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(3);
		await expect(editable(page).locator('table tr').nth(1).locator('td')).toHaveCount(3);
		await expectEditorHtmlIsParseable(page);
	});

	test('command states reflect table selection context', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectTableCell(page, 0, 0);

		await expect.poll(() => isTableCommandEnabled(page, 'mergeTableCells')).toBe(false);
		await expect.poll(() => isTableCommandEnabled(page, 'splitTableCell')).toBe(false);

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
			editor.execute('mergeTableCells');
		});

		await expect.poll(() => isTableCommandEnabled(page, 'splitTableCell')).toBe(true);
		await expect.poll(() => isTableCommandEnabled(page, 'mergeTableCells')).toBe(false);
		await expectEditorHtmlIsParseable(page);
	});

	test('delete column handles colspan-covered cells without leaving dangling spans', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<table><tr><td colspan="2"><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td><td><p>E</p></td></tr></table>',
		);
		await selectTableCell(page, 1, 1);
		await executeTableCommand(page, 'deleteTableColumn');

		await expect
			.poll(async () => getData(page))
			.toBe(
				'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>E</p></td></tr></table><p></p>',
			);
		await expectEditorHtmlIsParseable(page);
	});

	test('merge + split round-trips selected 2×2 table cells', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await selectTableCell(page, 0, 0);

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
			editor.execute('mergeTableCells');
		});

		await expect(editable(page).locator('td[colspan="2"]')).toHaveCount(1);
		await expect(editable(page).locator('td[rowspan="2"]')).toHaveCount(1);
		await expect.poll(async () => getData(page)).toContain('colspan="2"');

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('splitTableCell');
		});

		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table tr').first().locator('td')).toHaveCount(2);
		await expect(editable(page).locator('table tr').nth(1).locator('td')).toHaveCount(2);
		await expect
			.poll(async () => getData(page))
			.toBe(
				'<table><tr><td><p>A</p><p>B</p><p>C</p><p>D</p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><p></p>',
			);
		await expectEditorHtmlIsParseable(page);
	});

	test('typing after multi-cell table selection clears stale cell selection state', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await editable(page).focus();
		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: { execute: (name: string, options?: unknown) => void };
				}
			).editor;
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
		});

		await expect(editable(page).locator('.editor-table-cell-selected')).toHaveCount(4);
		await page.keyboard.type('X');

		await expect(editable(page).locator('.editor-table-cell-selected')).toHaveCount(0);
		expect(await getData(page)).toContain('<td><p>XA</p></td>');
		await expectEditorHtmlIsParseable(page);
	});

	test('table caption toggles on and off cleanly', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 0 });
			editor.execute('toggleTableCaption', { text: 'Cap' });
		});
		await expect(editable(page).locator('caption')).toHaveText('Cap');
		expect(await getData(page)).toContain('<caption>Cap</caption>');

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('toggleTableCaption');
		});

		await expect(editable(page).locator('caption')).toHaveCount(0);
		expect(await getData(page)).not.toContain('<caption>');
		await expectEditorHtmlIsParseable(page);
	});

	test('toggleTableCaption with text replaces existing caption text', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><caption>Old</caption><tr><td><p>A</p></td></tr></table>');
		await selectFirstTableCell(page);

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('toggleTableCaption', { text: 'New' });
		});

		await expect(editable(page).locator('caption')).toHaveText('New');
		const data = await getData(page);
		expect(data).toContain('<caption>New</caption>');
		expect(data).not.toContain('<caption>Old</caption>');
		await expectEditorHtmlIsParseable(page);
	});

	test('Layout table toolbar applies plain output mode flag and layout role', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectTableCell(page, 0, 0);

		await clickToolbar(page, 'Layout table');
		expect(await getData(page)).toContain('class="editor-layout-table editor-table-plain-output"');
		await expect(editable(page).locator('table')).toHaveAttribute('role', 'presentation');
		await expect(editable(page).locator('table')).toHaveAttribute('aria-label', 'Plain output table');
		await expectEditorHtmlIsParseable(page);
	});

	test('table properties, cell properties, captions, and layout output stay clean', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) {
				command.refresh();
			}
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
			editor.execute('cellProperties', { background: '#ffeeaa', header: true });
			editor.execute('tableProperties', {
				width: '100%',
				alignment: 'center',
				layout: 'layout',
				plainOutput: true,
			});
			editor.execute('toggleTableCaption', { text: 'Cap' });
		});

		const data = await getData(page);
		expect(data).toContain('<caption>Cap</caption>');
		expect(data).toContain('background-color:#ffeeaa');
		expect(data).toContain('editor-layout-table editor-table-plain-output');
		await expectEditorHtmlIsParseable(page);
	});

	test('toolbar property panels apply table options without native dialogs', async ({ page }) => {
		const dialogs: string[] = [];
		page.on('dialog', async dialog => {
			dialogs.push(`${dialog.type()}:${dialog.message()}`);
			await dialog.dismiss();
		});
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectFirstTableCell(page);

		await clickToolbar(page, 'Table caption');
		const captionPanel = page.locator('.ck-table-caption-dialog__panel:not([hidden])');
		await expect(captionPanel).toHaveCount(1);
		await captionPanel.locator('input[aria-label="Table caption text"]').fill('Panel Cap');
		await captionPanel.getByRole('button', { name: 'Apply table caption' }).click();
		await expect(editable(page).locator('caption')).toHaveText('Panel Cap');

		await selectFirstTableCell(page);
		await clickToolbar(page, 'Table properties');
		const tablePanel = page.locator('.ck-table-properties-dialog__panel:not([hidden])');
		await expect(tablePanel).toHaveCount(1);
		await expectPanelBelowEditorToolbar(page, '.ck-table-properties-dialog__panel:not([hidden])');
		await tablePanel.locator('input[aria-label="Table width"]').fill('100%');
		await tablePanel.locator('select[aria-label="Table alignment"]').selectOption('center');
		await tablePanel.getByRole('button', { name: 'Apply table properties' }).click();

		await selectFirstTableCell(page);
		await clickToolbar(page, 'Cell properties');
		const cellPanel = page.locator('.ck-cell-properties-dialog__panel:not([hidden])');
		await expect(cellPanel).toHaveCount(1);
		await cellPanel.locator('input[aria-label="Cell width"]').fill('80px');
		await cellPanel.locator('input[aria-label="Cell background"]').fill('#ffeeaa');
		await cellPanel.locator('input[aria-label="Cell header"]').check();
		await cellPanel.getByRole('button', { name: 'Apply cell properties' }).click();

		await selectFirstTableCell(page);
		await clickToolbar(page, 'Resize column');
		const resizePanel = page.locator('.ck-table-column-resize-dialog__panel:not([hidden])');
		await expect(resizePanel).toHaveCount(1);
		await resizePanel.locator('input[aria-label="Column width"]').fill('120px');
		await resizePanel.getByRole('button', { name: 'Apply column resize' }).click();

		expect(dialogs).toEqual([]);
		const data = await getData(page);
		expect(data).toContain('<caption>Panel Cap</caption>');
		expect(data).toContain('<col style="width:120px">');
		expect(data).toContain('style="background-color:#ffeeaa"');
		expect(data).toContain('scope="col"');
		expect(data).toContain('style="width:100%;margin-left:auto;margin-right:auto');
		await expectEditorHtmlIsParseable(page);
	});

	test('cell property commands apply to full selections and clear on explicit values', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td><td><p>C</p></td></tr></table>');
		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) {
				command.refresh();
			}
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 2 });
			editor.execute('cellProperties', { width: '60px', background: '#aabbcc', header: true });
		});

		const cellStyles = await editable(page)
			.locator('table tr td, table tr th')
			.evaluateAll(cells =>
				cells.map(cell => ({
					style: cell.getAttribute('style') ?? '',
					scope: cell.getAttribute('scope'),
				})),
			);
		for (const style of cellStyles) {
			expect(style.style).toContain('width:60px');
			expect(style.style).toContain('background-color:#aabbcc');
			expect(style.scope).toBe('col');
		}
		const allScopes = cellStyles.map(cell => cell.scope);
		expect(allScopes).toEqual(['col', 'col', 'col']);

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) {
				command.refresh();
			}
			editor.execute('cellProperties', { width: null, background: null, header: null });
		});

		const cleanedStyles = await editable(page)
			.locator('table tr td, table tr th')
			.evaluateAll(cells => cells.map(cell => cell.getAttribute('style') ?? ''));
		for (const style of cleanedStyles) {
			expect(style).not.toMatch(/(?:^|;)\s*width\s*:/);
			expect(style).not.toContain('background-color:#aabbcc');
			expect(style).not.toContain('scope=');
		}
		await expectEditorHtmlIsParseable(page);
	});

	test('table properties clear when null/false is passed', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectFirstTableCell(page);

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('tableProperties', {
				width: '100%',
				alignment: 'center',
				layout: 'layout',
				plainOutput: true,
			});
		});

		let data = await getData(page);
		expect(data).toContain('editor-layout-table editor-table-plain-output');
		expect(data).toContain('style=\"width:100%;margin-left:auto;margin-right:auto');
		expect(data).toContain('aria-label="Plain output table"');

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('tableProperties', {
				width: null,
				alignment: 'default',
				layout: null,
				plainOutput: false,
			});
		});

		data = await getData(page);
		expect(data).not.toContain('editor-layout-table');
		expect(data).not.toContain('editor-table-plain-output');
		expect(data).not.toContain('style="width:100%;margin-left:auto;margin-right:auto');
		expect(data).not.toContain('aria-label="Plain output table"');
		await expectEditorHtmlIsParseable(page);
	});

	test('toolbar property panel fields are pointer-focusable for real typing', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await selectFirstTableCell(page);

		await clickToolbar(page, 'Cell properties');
		const cellPanel = page.locator('.ck-cell-properties-dialog__panel:not([hidden])');
		await expect(cellPanel).toHaveCount(1);

		const width = cellPanel.locator('input[aria-label="Cell width"]');
		const background = cellPanel.locator('input[aria-label="Cell background"]');
		await width.click();
		await page.keyboard.type('80px');
		await background.click();
		await page.keyboard.type('#ffeeaa');
		expect(await width.inputValue()).toBe('80px');
		expect(await background.inputValue()).toBe('#ffeeaa');

		await cellPanel.locator('input[aria-label="Cell header"]').click();
		await page.keyboard.press('Enter');

		const data = await getData(page);
		expect(data).toContain('style="width:80px;background-color:#ffeeaa"');
		await expectEditorHtmlIsParseable(page);
	});

	test('Tab navigation adds a row from the final cell and Shift+Tab does not create rows', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await selectTableCell(page, 1, 1);
		await editable(page).click();

		await page.keyboard.press('Tab');
		await expect(editable(page).locator('table tr')).toHaveCount(3);

		await selectTableCell(page, 0, 0);
		const rowsBefore = await editable(page).locator('table tr').count();
		await page.keyboard.press('Shift+Tab');
		await expect(editable(page).locator('table tr')).toHaveCount(rowsBefore);

		const data = await getData(page);
		expect(data).toContain('<tr><td><p>C</p></td><td><p>D</p></td></tr>');
		expect(data).toContain('<tr><td><p></p></td><td><p></p></td></tr>');
	});

	test('delete final row/column removes the whole table cleanly', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<table><tr><td><p>A</p></td></tr></table>');
		await selectFirstTableCell(page);

		await executeTableCommand(page, 'deleteTableRow');
		await expect(editable(page).locator('table')).toHaveCount(0);
		let data = await getData(page);
		expect(data).toBe('<p></p>');
		expect(data).toContain('<p></p>');

		await setData(page, '<table><tr><td><p>B</p></td></tr></table>');
		await selectFirstTableCell(page);
		await executeTableCommand(page, 'deleteTableColumn');
		await expect(editable(page).locator('table')).toHaveCount(0);
		data = await getData(page);
		expect(data).toBe('<p></p>');
		await expectEditorHtmlIsParseable(page);
	});

	test('merge/split are undoable with explicit undo/redo', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(
			page,
			'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		await selectTableCell(page, 0, 0);

		const before = await getData(page);
		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
			editor.execute('mergeTableCells');
		});

		await expect(editable(page).locator('td[colspan="2"]')).toHaveCount(1);
		await expect.poll(async () => getData(page)).toContain('colspan="2"');
		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						execute: (name: string) => void;
						commands: Iterable<[string, { refresh: () => void }]>;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('undo');
		});

		await expect.poll(async () => getData(page)).toBe(before);

		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						execute: (name: string) => void;
						commands: Iterable<[string, { refresh: () => void }]>;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('redo');
		});
		await expect.poll(async () => getData(page)).toContain('colspan="2"');
		await expectEditorHtmlIsParseable(page);
	});

	test('undo/redo works after insert table', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Before</p>');
		await setSelectionInBlock(page, 0, 'end');

		await clickToolbar(page, 'Insert 2×2 table');
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table td')).toHaveCount(4);

		await executeInEditor(page, () => {
			const editor = (window as Window & { editor: { execute: (name: string) => void } }).editor;
			editor.execute('undo');
		});
		await expect(editable(page).locator('table')).toHaveCount(0);
		expect(await getData(page)).toBe('<p>Before</p>');

		await executeInEditor(page, () => {
			const editor = (window as Window & { editor: { execute: (name: string) => void } }).editor;
			editor.execute('redo');
		});
		await expect(editable(page).locator('table tr')).toHaveCount(2);
		await expect(editable(page).locator('table td')).toHaveCount(4);
		await expectEditorHtmlIsParseable(page);
	});

	test('table commands are disabled outside table selection', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>Outside table</p>');
		await setSelectionInBlock(page, 0, 0);
		await expect
			.poll(() =>
				page.evaluate(() => {
					const editor = (
						window as Window & {
							editor: {
								commands: {
									get: (name: string) => { isEnabled: boolean } | undefined;
								};
							};
						}
					).editor;
					const command = editor.commands.get('mergeTableCells');
					return command?.isEnabled ?? false;
				}),
			)
			.toBe(false);

		const before = await getData(page);
		await executeInEditor(page, () => {
			const editor = (
				window as Window & {
					editor: {
						execute: (name: string) => void;
						commands: Iterable<[string, { refresh: () => void }]>;
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('mergeTableCells');
		});
		expect(await getData(page)).toBe(before);
		await expectEditorHtmlIsParseable(page);
	});
});

async function executeTableCommand(
	page: Parameters<typeof setData>[0],
	name: string,
	options?: unknown,
): Promise<void> {
	await page.evaluate(
		([commandName, commandOptions]: [string, unknown]) => {
			const editor = (
				window as Window & {
					editor: {
						commands: Iterable<[string, { refresh: () => void }]>;
						execute: (name: string, options?: unknown) => void;
						editing?: { forceRender: () => void };
					};
				}
			).editor;
			for (const [, command] of editor.commands) {
				command.refresh();
			}
			editor.execute(commandName, commandOptions);
			editor.editing?.forceRender();
		},
		[name, options] as [string, unknown],
	);
	await refreshCommands(page);
}

async function isTableCommandEnabled(page: Parameters<typeof setData>[0], commandName: string): Promise<boolean> {
	await refreshCommands(page);
	return page.evaluate((name: string) => {
		const editor = (
			window as Window & {
				editor: {
					commands: {
						get: (name: string) => { isEnabled: boolean } | undefined;
					};
				};
			}
		).editor;
		return editor.commands.get(name)?.isEnabled ?? false;
	}, commandName);
}

async function executeInEditor(page: Parameters<typeof setData>[0], callback: () => void): Promise<void> {
	const script = callback.toString();
	await page.evaluate(scriptText => {
		const editor = (
			window as Window & {
				editor: {
					commands: {
						get(name: string): { refresh: () => void } | undefined;
					};
					execute: (name: string, options?: unknown) => unknown;
				};
			}
		).editor;
		const payload = new Function(`return (${scriptText})`)() as () => void;
		const originalExecute = editor.execute;
		editor.execute = (name: string, options?: unknown) => {
			editor.commands.get(name)?.refresh();
			return originalExecute.call(editor, name, options);
		};
		try {
			payload();
		} finally {
			editor.execute = originalExecute;
		}
	}, script);
	await page.evaluate(() => {
		const editor = (window as Window & { editor: { editing?: { forceRender: () => void } } }).editor;
		editor.editing?.forceRender();
	});
	await refreshCommands(page);
}

async function expectPanelBelowEditorToolbar(
	page: Parameters<typeof setData>[0],
	panelSelector: string,
): Promise<void> {
	const geometry = await page.evaluate(selector => {
		const toolbar = document.querySelector<HTMLElement>('.ck-editor > .ck-toolbar');
		const panel = document.querySelector<HTMLElement>(selector);
		if (!toolbar || !panel) {
			return {
				missing: {
					toolbar: !toolbar,
					panel: !panel,
				},
			};
		}
		const toolbarRect = toolbar.getBoundingClientRect();
		const panelRect = panel.getBoundingClientRect();
		return {
			toolbarBottom: toolbarRect.bottom,
			panelTop: panelRect.top,
			overlap: panelRect.top < toolbarRect.bottom && panelRect.bottom > toolbarRect.top,
		};
	}, panelSelector);

		if ('missing' in geometry) {
			throw new Error(`editor toolbar and floating panel should both be present: ${JSON.stringify(geometry.missing)}`);
		}
		expect(geometry.overlap, `panel ${panelSelector} must not overlap the editor toolbar`).toBe(false);
	expect(geometry.panelTop, `panel ${panelSelector} should open below the editor toolbar`).toBeGreaterThanOrEqual(
		geometry.toolbarBottom,
	);
}

async function selectTableCell(
	page: Parameters<typeof setData>[0],
	rowIndex: number,
	columnIndex: number,
): Promise<void> {
	await page.evaluate(
		([row, column]) => {
			const editor = (
				window as Window & {
					editor: {
						execute: (name: string, options?: unknown) => void;
						commands: Iterable<[string, { refresh: () => void }]>;
						editing?: { forceRender: () => void };
					};
				}
			).editor;
			for (const [, command] of editor.commands) command.refresh();
			editor.execute('selectTableCells', {
				fromRow: row,
				fromColumn: column,
				toRow: row,
				toColumn: column,
			});
			editor.editing?.forceRender();
		},
		[rowIndex, columnIndex],
	);
	await refreshCommands(page);
}
