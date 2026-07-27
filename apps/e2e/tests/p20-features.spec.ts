// SPDX-License-Identifier: MIT

import { expect, type Page, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	flushEditorCommands,
	getData,
	selectBlockRange,
	selectModelElement,
	setSelectionInBlock,
	setData,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

const P20_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P20_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);
const P20_DEMO = `${CLASSIC_DEMO}?probes=1`;

interface P20BrowserProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	run(page: Page): Promise<void>;
}

async function bootPhase20Editor(page: Page): Promise<void> {
	await waitForClassicEditor(page, P20_DEMO);
}

async function floatingToolbar(page: Page) {
	return page.locator('[data-editor-clone-floating-toolbar="true"]');
}

async function blockToolbar(page: Page) {
	return page.locator('[data-editor-clone-block-toolbar="true"]');
}

async function contextualToolbar(page: Page) {
	return page.locator('[data-editor-clone-contextual-toolbar="true"]');
}

async function commandPalette(page: Page) {
	return page.locator('[data-editor-clone-command-palette="true"]');
}

async function setSelectionInFirstTableCell(page: Page): Promise<void> {
	await page.evaluate(() => {
		type W = {
			createPositionAt: (target: unknown, offset: number | 'end') => unknown;
			setSelection: (position: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					model: {
						change: (fn: (writer: W) => void) => void;
						getRoot: (
							name: string,
						) => { getChild: (index: number) => { getChild: (index: number) => unknown } } | null;
					};
					editing: { forceRender: () => void };
				};
			}
		).editor;
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => {
			const table = editor.model.getRoot('main')!.getChild(0);
			const row = table.getChild(0) as { getChild: (index: number) => unknown };
			const cell = row.getChild(0) as { getChild: (index: number) => unknown };
			const paragraph = cell.getChild(0);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});
		editor.editing.forceRender();
	});
	await flushEditorCommands(page);
}

async function setComposing(page: Page, value: boolean): Promise<void> {
	await page.evaluate(isComposing => {
		const editor = (
			window as Window & {
				editor: { editing: { view: { _setComposing?: (value: boolean) => void } } };
			}
		).editor;
		editor.editing.view._setComposing?.(isComposing as boolean);
	}, value);
	await flushEditorCommands(page);
}

const P20_BROWSER_MATRIX: readonly P20BrowserProbe[] = [
	{
		id: 'floating-toolbar-selection-bold-command',
		phase: 'P20',
		slice: 'S01',
		title: 'Floating toolbar appears for selected inline text and executes inline formatting',
		run: async page => {
			await setData(page, '<p>abcdef</p>');
			await selectBlockRange(page, 0, 1, 5);
			const bubble = await floatingToolbar(page);

			await expect(bubble).toHaveCount(1);
			await expect(bubble).toBeVisible();
			await expect(bubble).toHaveAttribute('data-editor-clone-floating-toolbar-anchor', 'selection');
			await expect(bubble.locator('button[aria-label="Bold"]')).toHaveCount(1);
			await expect(editable(page)).toBeFocused();

			await bubble.locator('button[aria-label="Bold"]').click();
			await flushEditorCommands(page);

			await expect.poll(() => getData(page)).toBe('<p>a<strong>bcde</strong>f</p>');
		},
	},
	{
		id: 'floating-toolbar-keyboard-access-and-escape',
		phase: 'P20',
		slice: 'S01',
		title: 'Alt+F10 reaches the floating toolbar and Escape returns focus to the editable',
		run: async page => {
			await setData(page, '<p>keyboard access</p>');
			await selectBlockRange(page, 0, 0, 8);
			const bubble = await floatingToolbar(page);
			await expect(bubble).toBeVisible();

			await page.keyboard.press('Alt+F10');
			await expect(bubble.locator('button[aria-label="Bold"]')).toBeFocused();

			await page.keyboard.press('Escape');
			await expect(bubble).toBeHidden();
			await expect(editable(page)).toBeFocused();
		},
	},

	{
		id: 'block-toolbar-left-rail-block-actions',
		phase: 'P20',
		slice: 'S02',
		title: 'Block toolbar rail converts, moves, duplicates, and deletes the current block',
		run: async page => {
			await setData(page, '<p>A</p><p>B</p><p>C</p>');
			await setSelectionInBlock(page, 0, 0);
			await flushEditorCommands(page);
			const rail = await blockToolbar(page);

			await expect(rail).toHaveCount(1);
			await expect(rail).toBeVisible();
			await expect(rail).toHaveAttribute('data-editor-clone-block-toolbar-block-index', '0');
			await rail.locator('select[aria-label="Block type"]').selectOption('heading2');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<h2>A</h2><p>B</p><p>C</p>');

			await rail.locator('button[aria-label="Move block down"]').click();
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>B</p><h2>A</h2><p>C</p>');

			await rail.locator('button[aria-label="Duplicate block"]').click();
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>B</p><h2>A</h2><h2>A</h2><p>C</p>');

			await rail.locator('button[aria-label="Delete block"]').click();
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<p>B</p><h2>A</h2><p>C</p>');
		},
	},
	{
		id: 'block-toolbar-copy-link-persistent-anchor',
		phase: 'P20',
		slice: 'S02',
		title: 'Block toolbar copy-link command creates a persistent block anchor',
		run: async page => {
			await setData(page, '<p>Alpha</p><p>Beta</p>');
			await setSelectionInBlock(page, 1, 0);
			await flushEditorCommands(page);
			const rail = await blockToolbar(page);

			await expect(rail).toBeVisible();
			await rail.locator('button[aria-label="Copy link to block"]').click();
			await flushEditorCommands(page);
			await expect(rail).toHaveAttribute('data-editor-clone-block-toolbar-last-link', /#editor-block-[a-z0-9]{11}$/);
			await expect
				.poll(() => getData(page))
				.toMatch(
					/<p id="editor-block-[a-z0-9]{11}" data-editor-clone-block-link-id="editor-block-[a-z0-9]{11}">Beta<\/p>/,
				);
		},
	},

	{
		id: 'contextual-toolbar-table-local-actions',
		phase: 'P20',
		slice: 'S03',
		title: 'Contextual toolbar appears for table widgets and executes table-local actions',
		run: async page => {
			await setData(page, '<table><tbody><tr><td>A</td><td>B</td></tr></tbody></table><p>After</p>');
			await setSelectionInFirstTableCell(page);
			const local = await contextualToolbar(page);

			await expect(local).toHaveCount(1);
			await expect(local).toBeVisible();
			await expect(local).toHaveAttribute('data-editor-clone-contextual-toolbar-target', 'table');
			await expect(local.locator('button[aria-label="Insert row below"]')).toBeEnabled();

			await local.locator('button[aria-label="Insert row below"]').click();
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toContain('<tr><td><p>A</p></td><td><p>B</p></td></tr><tr>');
		},
	},
	{
		id: 'contextual-toolbar-image-keyboard-and-composition',
		phase: 'P20',
		slice: 'S03',
		title: 'Contextual toolbar exposes image tools, supports Alt+F8, and stays closed during composition',
		run: async page => {
			await setData(page, '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>');
			await selectModelElement(page, 0);
			await flushEditorCommands(page);
			const local = await contextualToolbar(page);

			await expect(local).toBeVisible();
			await expect(local).toHaveAttribute('data-editor-clone-contextual-toolbar-target', 'image');
			await page.keyboard.press('Alt+F8');
			await expect(local.locator('button[aria-label="Image caption"]')).toBeFocused();

			await local.locator('select[aria-label="Image style"]').selectOption('alignRight');
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toContain('image-style-align-right');

			await setComposing(page, true);
			await selectModelElement(page, 0);
			await expect(local).toBeHidden();
			await setComposing(page, false);
			await selectModelElement(page, 0);
			await expect(local).toBeVisible();
		},
	},

	{
		id: 'command-palette-formatting-and-keyboard-search',
		phase: 'P20',
		slice: 'S04',
		title: 'Command palette opens with Ctrl/Cmd+K, searches, executes formatting, and restores focus',
		run: async page => {
			await setData(page, '<p>abcdef</p>');
			await selectBlockRange(page, 0, 1, 5);
			await page.keyboard.press('Control+K');
			const palette = await commandPalette(page);
			await expect(palette).toBeVisible();
			await expect(palette.locator('input[data-editor-clone-command-palette-input="true"]')).toBeFocused();

			await palette.locator('input[data-editor-clone-command-palette-input="true"]').fill('bold');
			await expect(palette).toHaveAttribute('data-editor-clone-command-palette-active', 'command:bold');
			await palette.locator('[data-editor-clone-command-palette-action="command:bold"]').click();
			await flushEditorCommands(page);

			await expect(palette).toBeHidden();
			await expect(editable(page)).toBeFocused();
			await expect.poll(() => getData(page)).toBe('<p>a<strong>bcde</strong>f</p>');
		},
	},
	{
		id: 'command-palette-block-conversion-and-composition',
		phase: 'P20',
		slice: 'S04',
		title: 'Command palette converts blocks and remains closed during IME composition',
		run: async page => {
			await setData(page, '<p>Convert me</p><p>After</p>');
			await setSelectionInBlock(page, 0, 0);
			await page.keyboard.press('Control+K');
			const palette = await commandPalette(page);
			await expect(palette).toBeVisible();

			await palette.locator('input[data-editor-clone-command-palette-input="true"]').fill('heading 2');
			await palette.locator('[data-editor-clone-command-palette-action="heading:heading2"]').click();
			await flushEditorCommands(page);
			await expect.poll(() => getData(page)).toBe('<h2>Convert me</h2><p>After</p>');

			await setComposing(page, true);
			await page.keyboard.press('Control+K');
			await expect(palette).toBeHidden();
			await setComposing(page, false);
			await page.keyboard.press('Control+K');
			await expect(palette).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(palette).toBeHidden();
			await expect(editable(page)).toBeFocused();
		},
	},
	{
		id: 'ui-i18n-rtl-shell-and-content-direction',
		phase: 'P20',
		slice: 'S05',
		title: 'UI catalog labels render in zh-CN while RTL chrome stays independent from LTR content',
		run: async page => {
			await waitForClassicEditor(
				page,
				`${P20_DEMO}&uiLanguage=zh-CN&uiDir=rtl&contentLanguage=en&contentDir=ltr`,
			);
			const shell = page.locator('[data-editor-clone-editor-ui="true"]');
			await expect(shell).toHaveAttribute('lang', 'zh-CN');
			await expect(shell).toHaveAttribute('dir', 'rtl');
			await expect(shell).toHaveAttribute('data-editor-clone-ui-direction', 'rtl');

			await expect(editable(page)).toHaveAttribute('lang', 'en');
			await expect(editable(page)).toHaveAttribute('dir', 'ltr');
			await expect(editable(page)).toHaveAttribute('data-editor-clone-content-direction', 'ltr');

			await expect(page.locator('[role="toolbar"][aria-label="编辑器工具栏"]').first()).toBeVisible();
			await expect(page.locator('button[aria-label="加粗"]').first()).toBeVisible();

			await setData(page, '<p>abcdef</p>');
			await selectBlockRange(page, 0, 1, 5);
			await page.keyboard.press('Control+K');
			const palette = await commandPalette(page);
			await expect(palette).toBeVisible();
			await expect(palette).toHaveAttribute('aria-label', '命令面板');
			await expect(palette).toHaveAttribute('dir', 'rtl');
			const input = palette.locator('input[data-editor-clone-command-palette-input="true"]');
			await expect(input).toHaveAttribute('placeholder', '输入命令或操作…');
			await input.fill('加粗');
			await expect(palette).toHaveAttribute('data-editor-clone-command-palette-active', 'command:bold');
		},
	},

	{
		id: 'floating-toolbar-composition-suppression',
		phase: 'P20',
		slice: 'S01',
		title: 'Floating toolbar stays closed during IME composition and reopens afterwards',
		run: async page => {
			await setData(page, '<p>composition guard</p>');
			const bubble = await floatingToolbar(page);

			await setComposing(page, true);
			await selectBlockRange(page, 0, 0, 11);
			await expect(bubble).toBeHidden();
			await expect(editable(page)).toBeFocused();

			await setComposing(page, false);
			await selectBlockRange(page, 0, 0, 11);
			await expect(bubble).toBeVisible();
		},
	},
];

test.describe(`P20 browser feature matrix (${P20_FEATURE_ROUNDS} rounds)`, () => {
	for (let round = 1; round <= P20_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P20_FEATURE_ROUNDS);

		for (const probe of P20_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await bootPhase20Editor(page);
				await probe.run(page);
			});
		}
	}
});
