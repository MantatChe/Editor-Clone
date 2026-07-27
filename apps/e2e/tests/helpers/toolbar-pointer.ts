// SPDX-License-Identifier: MIT

import { expect, type Locator, type Page } from '@playwright/test';
import {
	editable,
	fillImageInsertUrlDialog,
	flushEditorCommands,
	getData,
	selectBlockRange,
	selectModelElement,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './classic-editor.js';

export const TOOLBAR_MATRIX_ROUNDS = Number(process.env.TOOLBAR_MATRIX_ROUNDS ?? 10);

export async function bootEditor(page: Page): Promise<void> {
	await waitForClassicEditor(page);
}

export async function clickPointerCenter(page: Page, locator: Locator): Promise<void> {
	await locator.scrollIntoViewIfNeeded();
	await expect(locator).toBeVisible();
	const box = await locator.boundingBox();
	if (!box) throw new Error('Control has no layout box for pointer click');
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

export async function expectToolbarIconVisible(trigger: Locator, label: string): Promise<void> {
	await expect(trigger).toBeVisible();
	const icon = trigger.locator('.ck-button__icon svg');
	await expect(icon).toHaveCount(1);
	const box = await icon.boundingBox();
	expect(box?.width ?? 0, `${label} icon width`).toBeGreaterThan(4);
	expect(box?.height ?? 0, `${label} icon height`).toBeGreaterThan(4);
}

export interface EditorEffectExpectation {
	readonly dataContains?: readonly string[];
	readonly dataExcludes?: readonly string[];
	readonly domSelectors?: readonly { readonly selector: string; readonly count?: number }[];
	readonly domAttributes?: readonly {
		readonly selector: string;
		readonly attribute: string;
		readonly value: string | RegExp;
	}[];
	readonly domTextContains?: readonly string[];
}

export async function expectEditorEffects(page: Page, expected: EditorEffectExpectation): Promise<void> {
	const data = await getData(page);
	for (const fragment of expected.dataContains ?? []) {
		expect(data, `getData contains ${fragment}`).toContain(fragment);
	}
	for (const fragment of expected.dataExcludes ?? []) {
		expect(data, `getData excludes ${fragment}`).not.toContain(fragment);
	}

	const root = editable(page);
	for (const { selector, count = 1 } of expected.domSelectors ?? []) {
		await expect(root.locator(selector), `DOM ${selector}`).toHaveCount(count);
	}
	for (const { selector, attribute, value } of expected.domAttributes ?? []) {
		const target = root.locator(selector).first();
		await expect(target, `DOM ${selector}[${attribute}]`).toHaveCount(1);
		if (value instanceof RegExp) {
			await expect(target).toHaveAttribute(attribute, value);
		} else {
			await expect(target).toHaveAttribute(attribute, value);
		}
	}
	for (const text of expected.domTextContains ?? []) {
		await expect(root, `editable text contains ${text}`).toContainText(text);
	}
}

export function editorToolbar(page: Page): Locator {
	return page.getByRole('toolbar', { name: 'Editor toolbar' });
}

export async function pointerApplyLink(
	page: Page,
	href: string,
	blockIndex: number,
	start: number,
	end: number,
): Promise<void> {
	await selectBlockRange(page, blockIndex, start, end);
	await pointerApplyLinkAtCurrentSelection(page, href);
}

export async function pointerApplyLinkAtCurrentSelection(page: Page, href: string): Promise<void> {
	await clickPointerCenter(page, linkDialogTrigger(page));
	const panel = linkDialogPanel(page);
	await expect(panel).toBeVisible();
	await panel.locator('input[aria-label="Link URL"]').fill(href);
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply link"]'));
	await flushEditorCommands(page);
}

export async function pointerApplyBookmark(page: Page, name: string, blockIndex: number, offset = 0): Promise<void> {
	await setSelectionInBlock(page, blockIndex, offset);
	await clickPointerCenter(page, page.locator('.ck-bookmark-dialog > button[aria-label="Bookmark"]'));
	await expect(page.locator('.ck-bookmark-dialog__panel:not([hidden])')).toBeVisible();
	await page.locator('input[aria-label="Bookmark name"]').fill(name);
	await clickPointerCenter(page, page.locator('.ck-bookmark-dialog__panel button[aria-label="Apply bookmark"]'));
	await flushEditorCommands(page);
}

export async function pointerLinkToBookmark(
	page: Page,
	bookmarkId: string,
	blockIndex: number,
	start: number,
	end: number,
): Promise<void> {
	await selectBlockRange(page, blockIndex, start, end);
	await pointerLinkToBookmarkAtCurrentSelection(page, bookmarkId);
}

export async function pointerLinkToBookmarkAtCurrentSelection(page: Page, bookmarkId: string): Promise<void> {
	await clickPointerCenter(page, linkDialogTrigger(page));
	const panel = linkDialogPanel(page);
	await expect(panel).toBeVisible();
	await panel.locator('select[aria-label="Link bookmark"]').selectOption(bookmarkId);
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply link"]'));
	await flushEditorCommands(page);
}

function linkDialogTrigger(page: Page): Locator {
	return editorToolbar(page).locator('.ck-link-dialog > button[aria-label="Link"]');
}

function linkDialogPanel(page: Page): Locator {
	return editorToolbar(page).locator('.ck-link-dialog__panel:not([hidden])');
}

export async function pointerApplyListProperties(
	page: Page,
	options: { readonly start?: string; readonly reversed?: boolean },
): Promise<void> {
	await clickPointerCenter(page, page.locator('.ck-list-properties-dialog > button[aria-label="List properties"]'));
	await expect(page.locator('.ck-list-properties-dialog__panel:not([hidden])')).toBeVisible();
	if (options.start !== undefined) {
		await page.locator('input[aria-label="List start number"]').fill(options.start);
	}
	if (options.reversed !== undefined) {
		const reversed = page.locator('input[aria-label="Reversed list"]');
		if (options.reversed) await reversed.check();
		else await reversed.uncheck();
	}
	await clickPointerCenter(page, page.locator('button[aria-label="Apply list properties"]'));
}

export async function pointerApplyTableCaption(page: Page, text: string): Promise<void> {
	const toolbar = editorToolbar(page);
	await clickPointerCenter(page, toolbar.locator('.ck-table-caption-dialog > button[aria-label="Table caption"]'));
	const panel = toolbar.locator('.ck-table-caption-dialog__panel:not([hidden])');
	await expect(panel).toBeVisible();
	await panel.locator('input[aria-label="Table caption text"]').fill(text);
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply table caption"]'));
	await flushEditorCommands(page);
}

export async function pointerApplyTableProperties(
	page: Page,
	options: { readonly width?: string; readonly alignment?: 'default' | 'left' | 'center' | 'right' },
): Promise<void> {
	const toolbar = editorToolbar(page);
	await clickPointerCenter(
		page,
		toolbar.locator('.ck-table-properties-dialog > button[aria-label="Table properties"]'),
	);
	const panel = toolbar.locator('.ck-table-properties-dialog__panel:not([hidden])');
	await expect(panel).toBeVisible();
	if (options.width !== undefined) {
		await panel.locator('input[aria-label="Table width"]').fill(options.width);
	}
	if (options.alignment !== undefined) {
		await panel.locator('select[aria-label="Table alignment"]').selectOption(options.alignment);
	}
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply table properties"]'));
	await flushEditorCommands(page);
}

export async function pointerApplyCellProperties(
	page: Page,
	options: { readonly width?: string; readonly background?: string; readonly header?: boolean },
): Promise<void> {
	const toolbar = editorToolbar(page);
	await clickPointerCenter(
		page,
		toolbar.locator('.ck-cell-properties-dialog > button[aria-label="Cell properties"]'),
	);
	const panel = toolbar.locator('.ck-cell-properties-dialog__panel:not([hidden])');
	await expect(panel).toBeVisible();
	if (options.width !== undefined) {
		await panel.locator('input[aria-label="Cell width"]').fill(options.width);
	}
	if (options.background !== undefined) {
		await panel.locator('input[aria-label="Cell background"]').fill(options.background);
	}
	if (options.header !== undefined) {
		const header = panel.locator('input[aria-label="Cell header"]');
		if (options.header) await header.check();
		else await header.uncheck();
	}
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply cell properties"]'));
	await flushEditorCommands(page);
}

export async function pointerApplyTableColumnResize(page: Page, width: string): Promise<void> {
	const toolbar = editorToolbar(page);
	await clickPointerCenter(
		page,
		toolbar.locator('.ck-table-column-resize-dialog > button[aria-label="Resize column"]'),
	);
	const panel = toolbar.locator('.ck-table-column-resize-dialog__panel:not([hidden])');
	await expect(panel).toBeVisible();
	await panel.locator('input[aria-label="Column width"]').fill(width);
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply column resize"]'));
	await flushEditorCommands(page);
}

export async function prepareNumberedListSelection(
	page: Page,
	data = '<ol><li>One</li><li>Two</li></ol>',
): Promise<void> {
	await page.evaluate(html => {
		type W = {
			createPositionAt: (t: unknown, o: number | 'end') => unknown;
			setSelection: (p: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					setData: (d: string) => void;
					editing: { forceRender: () => void };
					model: {
						change: (fn: (w: W) => void) => void;
						getRoot: (
							n: string,
						) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
					};
				};
			}
		).editor;
		editor.setData(html);
		editor.editing.forceRender();
		editor.model.change(writer => {
			const list = editor.model.getRoot('main')!.getChild(0);
			const item = list.getChild(0);
			writer.setSelection(writer.createPositionAt(item, 'end'));
		});
	}, data);
}

export async function prepareNestedNumberedListSelection(page: Page): Promise<void> {
	await page.evaluate(() => {
		type W = {
			createPositionAt: (t: unknown, o: number | 'end') => unknown;
			setSelection: (p: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					setData: (d: string) => void;
					editing: { forceRender: () => void };
					model: {
						change: (fn: (w: W) => void) => void;
						getRoot: (
							n: string,
						) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
					};
				};
			}
		).editor;
		editor.setData('<ol start="2"><li>A<ol><li>B<ol><li>C</li></ol></li></ol></li></ol>');
		editor.editing.forceRender();
		editor.model.change(writer => {
			const list = editor.model.getRoot('main')!.getChild(0);
			const item = list.getChild(0);
			writer.setSelection(writer.createPositionAt(item, 0));
		});
	});
}

export async function pointerToggleLegalList(page: Page): Promise<void> {
	const legalList = page.locator('button[aria-label="Legal-style list"]');
	await expect(legalList).toBeEnabled();
	await clickPointerCenter(page, legalList);
}

export async function pointerInsertImage(
	page: Page,
	url: string,
	alt: string,
	blockIndex = 0,
	offset = 0,
): Promise<void> {
	await setSelectionInBlock(page, blockIndex, offset);
	await clickPointerCenter(page, page.locator('.ck-image-insert-url-dialog > button[aria-label="Insert image"]'));
	await fillImageInsertUrlDialog(page, url, alt);
	await clickPointerCenter(
		page,
		page.locator('.ck-image-insert-url-dialog__panel button[aria-label="Insert image from URL"]'),
	);
	await flushEditorCommands(page);
	await expect(editable(page).locator('figure.image img')).toHaveCount(1);
}

export async function pointerSelectFirstBlockImage(page: Page): Promise<void> {
	const index = await page.evaluate(() => {
		const root = (
			window as Window & {
				editor: {
					model: {
						getRoot: (n: string) => { childCount: number; getChild: (i: number) => { name: string } };
					};
				};
			}
		).editor.model.getRoot('main');
		for (let i = 0; i < root.childCount; i++) {
			if (root.getChild(i).name === 'image') return i;
		}
		throw new Error('No block image in document');
	});
	await selectModelElement(page, index);
	await flushEditorCommands(page);
	await expect(
		editorToolbar(page).locator('.ck-image-alt-dialog > button[aria-label="Image alt text"]'),
	).toBeEnabled();
}

export async function pointerApplyImageAlt(page: Page, alt: string): Promise<void> {
	const toolbar = editorToolbar(page);
	await clickPointerCenter(page, toolbar.locator('.ck-image-alt-dialog > button[aria-label="Image alt text"]'));
	const panel = toolbar.locator('.ck-image-alt-dialog__panel:not([hidden])');
	await expect(panel).toBeVisible();
	await panel.locator('input[aria-label="Image alt text"]').fill(alt);
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply image alt text"]'));
	await flushEditorCommands(page);
}

export async function pointerApplyImageLink(page: Page, href: string): Promise<void> {
	const toolbar = editorToolbar(page);
	await clickPointerCenter(page, toolbar.locator('.ck-image-link-dialog > button[aria-label="Image link"]'));
	const panel = toolbar.locator('.ck-image-link-dialog__panel:not([hidden])');
	await expect(panel).toBeVisible();
	await panel.locator('input[aria-label="Image link URL"]').fill(href);
	await clickPointerCenter(page, panel.locator('button[aria-label="Apply image link"]'));
	await flushEditorCommands(page);
}

export async function pointerBoldDomRange(page: Page, wordLength: number): Promise<void> {
	const editableEl = editable(page);
	await editableEl.click();
	await page.keyboard.press('Home');
	await page.keyboard.down('Shift');
	for (let i = 0; i < wordLength; i++) await page.keyboard.press('ArrowRight');
	await page.keyboard.up('Shift');
	await clickPointerCenter(page, editorToolbar(page).locator('button[aria-label="Bold"]'));
	await flushEditorCommands(page);
}

export { setData };
